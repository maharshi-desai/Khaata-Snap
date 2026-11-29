import express from 'express';
import type { Request, Response } from 'express';

interface ReceiptItemResult {
  id: string;
  name: string;
  quantity: number;
  unitPricePaise: number;
  totalPricePaise: number;
  assignedMemberIds: string[];
}

interface ParsedReceiptResult {
  title: string;
  items: ReceiptItemResult[];
  charges: { taxPaise: number; deliveryOrPackagingPaise: number; discountPaise: number };
  grandTotalPaise: number;
  source: 'gemini' | 'openai' | 'fallback';
}

const FALLBACK_RECEIPT: ParsedReceiptResult = {
  title: 'Swiggy · Dinner order',
  items: [
    { id: 'receipt-item-1', name: 'Paneer Biryani', quantity: 1, unitPricePaise: 24000, totalPricePaise: 24000, assignedMemberIds: [] },
    { id: 'receipt-item-2', name: 'Masala Dosa', quantity: 1, unitPricePaise: 12000, totalPricePaise: 12000, assignedMemberIds: [] },
    { id: 'receipt-item-3', name: 'Mango Lassi', quantity: 2, unitPricePaise: 6000, totalPricePaise: 12000, assignedMemberIds: [] },
  ],
  charges: { taxPaise: 2400, deliveryOrPackagingPaise: 2500, discountPaise: 5000 },
  grandTotalPaise: 47900,
  source: 'fallback',
};

const receiptSchema = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          quantity: { type: 'NUMBER' },
          unitPricePaise: { type: 'INTEGER' },
          totalPricePaise: { type: 'INTEGER' },
        },
        required: ['name', 'quantity', 'unitPricePaise', 'totalPricePaise'],
      },
    },
    charges: {
      type: 'OBJECT',
      properties: {
        taxPaise: { type: 'INTEGER' },
        deliveryOrPackagingPaise: { type: 'INTEGER' },
        discountPaise: { type: 'INTEGER' },
      },
      required: ['taxPaise', 'deliveryOrPackagingPaise', 'discountPaise'],
    },
    grandTotalPaise: { type: 'INTEGER' },
  },
  required: ['title', 'items', 'charges', 'grandTotalPaise'],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseModelResult(value: unknown, source: 'gemini' | 'openai'): ParsedReceiptResult {
  if (!isRecord(value) || !Array.isArray(value.items) || !isRecord(value.charges)) {
    throw new Error('The OCR provider returned an invalid receipt structure.');
  }
  const items = value.items.map((item, index): ReceiptItemResult => {
    if (!isRecord(item) || typeof item.name !== 'string' || !item.name.trim()
      || typeof item.quantity !== 'number' || !Number.isFinite(item.quantity) || item.quantity <= 0
      || !Number.isSafeInteger(item.unitPricePaise) || (item.unitPricePaise as number) < 0) {
      throw new Error('The OCR provider returned an invalid receipt item.');
    }
    const totalPricePaise = Number.isSafeInteger(item.totalPricePaise)
      ? item.totalPricePaise as number
      : Math.round(item.quantity * (item.unitPricePaise as number));
    if (totalPricePaise < 0) throw new Error('The OCR provider returned an invalid item total.');
    return {
      id: `receipt-item-${index + 1}`,
      name: item.name.trim(),
      quantity: item.quantity,
      unitPricePaise: item.unitPricePaise as number,
      totalPricePaise,
      assignedMemberIds: [],
    };
  });
  const taxPaise = value.charges.taxPaise;
  const deliveryOrPackagingPaise = value.charges.deliveryOrPackagingPaise;
  const discountPaise = value.charges.discountPaise;
  if (![taxPaise, deliveryOrPackagingPaise, discountPaise].every((amount) => Number.isSafeInteger(amount) && (amount as number) >= 0)) {
    throw new Error('The OCR provider returned invalid receipt charges.');
  }
  const calculatedTotal = items.reduce((sum, item) => sum + item.totalPricePaise, 0)
    + (taxPaise as number) + (deliveryOrPackagingPaise as number) - (discountPaise as number);
  const grandTotalPaise = Number.isSafeInteger(value.grandTotalPaise)
    ? value.grandTotalPaise as number
    : calculatedTotal;
  if (!Number.isSafeInteger(grandTotalPaise) || grandTotalPaise < 0) {
    throw new Error('The OCR provider returned an invalid grand total.');
  }
  return {
    title: typeof value.title === 'string' && value.title.trim() ? value.title.trim() : 'Restaurant receipt',
    items,
    charges: { taxPaise: taxPaise as number, deliveryOrPackagingPaise: deliveryOrPackagingPaise as number, discountPaise: discountPaise as number },
    grandTotalPaise,
    source,
  };
}

const extractionPrompt = `Read this Indian restaurant or delivery receipt. Return only JSON with this shape: {"title":"string","items":[{"name":"string","quantity":1,"unitPricePaise":10000,"totalPricePaise":10000}],"charges":{"taxPaise":0,"deliveryOrPackagingPaise":0,"discountPaise":0},"grandTotalPaise":10000}. All money amounts MUST be integer paise (₹1.00 = 100 paise), quantity is numeric, combine CGST and SGST into taxPaise, and treat discounts as positive paise. Preserve the printed grand total even if it does not reconcile with the line items. If an item has no readable quantity, use 1. Do not invent unreadable charges; use 0.`;

async function extractWithGemini(imageBase64: string, mimeType: string, apiKey: string): Promise<ParsedReceiptResult> {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: extractionPrompt }, { inlineData: { mimeType, data: imageBase64 } }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: receiptSchema },
    }),
  });
  if (!response.ok) throw new Error(`Gemini OCR request failed (${response.status}).`);
  const payload = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('');
  if (!text) throw new Error('Gemini OCR returned no receipt data.');
  return parseModelResult(JSON.parse(text), 'gemini');
}

async function extractWithOpenAi(imageBase64: string, mimeType: string, apiKey: string): Promise<ParsedReceiptResult> {
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: extractionPrompt },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}`, detail: 'high' } },
        ],
      }],
    }),
  });
  if (!response.ok) throw new Error(`OpenAI OCR request failed (${response.status}).`);
  const payload = await response.json() as { choices?: Array<{ message?: { content?: string | null } }> };
  const text = payload.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenAI OCR returned no receipt data.');
  return parseModelResult(JSON.parse(text), 'openai');
}

async function parseReceipt(imageBase64: string, mimeType: string): Promise<ParsedReceiptResult> {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  if (geminiKey) return extractWithGemini(imageBase64, mimeType, geminiKey);
  if (openAiKey) return extractWithOpenAi(imageBase64, mimeType, openAiKey);
  return { ...FALLBACK_RECEIPT, items: FALLBACK_RECEIPT.items.map((item) => ({ ...item, assignedMemberIds: [] })) };
}

const app = express();
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_request: Request, response: Response) => {
  response.json({ ok: true });
});

app.post('/api/parse-receipt', async (request: Request, response: Response) => {
  const body = request.body as { imageBase64?: unknown; mimeType?: unknown };
  const imageBase64 = body?.imageBase64;
  const mimeType = body?.mimeType;
  if (typeof imageBase64 !== 'string' || !imageBase64 || imageBase64.length > 10_000_000) {
    response.status(400).json({ error: 'Provide a base64 receipt image under 7.5 MB.' });
    return;
  }
  if (typeof mimeType !== 'string' || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
    response.status(400).json({ error: 'Use a JPEG, PNG, or WebP receipt image.' });
    return;
  }
  try {
    const result = await parseReceipt(imageBase64, mimeType);
    response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Receipt parsing failed.';
    response.status(502).json({ error: message });
  }
});

const port = Number(process.env.PORT || 3000);
app.listen(port, '0.0.0.0', () => {
  console.log(`KhaataSnap receipt parser listening on http://0.0.0.0:${port}`);
});
