import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import GroupCard from '../src/components/GroupCard';
import { useKhaataStore, type NewGroupFriend } from '../src/store/useKhaataStore';
import type { Bill } from '../src/types/receipt';
import { calculateGroupNetBalances } from '../src/utils/debtSimplifier';

function formatRupees(paise: number): string {
  const amount = Math.abs(paise);
  const rupees = Math.floor(amount / 100).toLocaleString('en-IN');
  return `₹${rupees}.${String(amount % 100).padStart(2, '0')}`;
}

function mostRecentBill(bills: Bill[]): Bill | undefined {
  return bills.reduce<Bill | undefined>((latest, bill) => !latest || bill.createdAt > latest.createdAt ? bill : latest, undefined);
}

const emptyFriend = (): NewGroupFriend => ({ name: '', upiId: '' });

export default function HomeScreen() {
  const { currentUser, members, groups, bills, isHydrated, setCurrentUser, createGroup, loadDemoData } = useKhaataStore();
  const insets = useSafeAreaInsets();
  const [userName, setUserName] = useState('');
  const [userUpiId, setUserUpiId] = useState('');
  const [groupName, setGroupName] = useState('');
  const [friends, setFriends] = useState<NewGroupFriend[]>([emptyFriend()]);
  const [createGroupVisible, setCreateGroupVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [scanAfterCreate, setScanAfterCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const groupSummaries = groups.map((group) => {
    const groupBills = bills.filter((bill) => bill.groupId === group.id);
    const balances = calculateGroupNetBalances(groupBills, group.memberIds);
    return {
      id: group.id,
      group,
      groupBills,
      netBalancePaise: currentUser ? balances[currentUser.id] ?? 0 : 0,
      members: group.memberIds.flatMap((id) => {
        const member = members.find((entry) => entry.id === id);
        return member ? [member] : [];
      }),
    };
  });
  const overallBalancePaise = groupSummaries.reduce((sum, summary) => sum + summary.netBalancePaise, 0);
  const balanceColor = overallBalancePaise > 0 ? '#16804A' : overallBalancePaise < 0 ? '#C2413B' : '#52525B';
  const summaryLabel = overallBalancePaise > 0 ? 'You are owed' : overallBalancePaise < 0 ? 'You owe' : 'You are all settled';

  const openCreateGroup = (forScan = false) => {
    setFormError('');
    setGroupName('');
    setFriends([emptyFriend()]);
    setScanAfterCreate(forScan);
    setCreateGroupVisible(true);
  };

  const submitProfile = async () => {
    if (!userName.trim()) {
      setFormError('Please enter your name to continue.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await setCurrentUser(userName, userUpiId);
    } catch {
      setFormError('Your profile could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const submitGroup = async () => {
    if (!groupName.trim() || !friends.some((friend) => friend.name.trim())) {
      setFormError('Enter a group name and at least one friend name.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const group = await createGroup(groupName, friends);
      setCreateGroupVisible(false);
      if (scanAfterCreate) router.push({ pathname: '/scan', params: { groupId: group.id } });
      else router.push({ pathname: '/group/[id]', params: { id: group.id } });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'The group could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const updateFriend = (index: number, key: keyof NewGroupFriend, value: string) => {
    setFriends((rows) => rows.map((friend, rowIndex) => rowIndex === index ? { ...friend, [key]: value } : friend));
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <FlatList
        data={groupSummaries}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <GroupCard
            group={item.group}
            members={item.members}
            lastBillTitle={mostRecentBill(item.groupBills)?.title}
            netBalancePaise={item.netBalancePaise}
            onPress={() => router.push({ pathname: '/group/[id]', params: { id: item.id } })}
          />
        )}
        contentContainerStyle={[styles.content, { flexGrow: 1, paddingBottom: 112 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={(
          <View>
            <View style={styles.header}>
              <View style={styles.brandMark}><Ionicons name="receipt-outline" size={20} color="#176B45" /></View>
              <View style={styles.brandCopy}>
                <Text style={styles.brand}>KhaataSnap</Text>
                <Text style={styles.headerHint}>Shared expenses, made simple</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Profile and demo" onPress={() => { setFormError(''); setProfileVisible(true); }} style={styles.profileButton}>
                <Ionicons name="person-circle-outline" size={26} color="#176B45" />
              </Pressable>
            </View>

            <Text style={styles.pageTitle}>Your groups</Text>
            <Text style={styles.pageSubtitle}>{currentUser ? `Welcome back, ${currentUser.name}` : 'Your shared expenses in one place'}</Text>

            <View style={styles.summaryCard}>
              <View style={styles.summaryTop}>
                <View style={styles.summaryIcon}><Ionicons name="wallet-outline" size={19} color="#176B45" /></View>
                <Text style={styles.summaryEyebrow}>NET BALANCE</Text>
              </View>
              <Text style={[styles.summaryAmount, { color: balanceColor }]}>
                {isHydrated ? `${overallBalancePaise < 0 ? '−' : ''}${formatRupees(overallBalancePaise)}` : '—'}
              </Text>
              <Text style={[styles.summaryLabel, { color: balanceColor }]}>{isHydrated ? summaryLabel : 'Loading balance'}</Text>
              <Text style={styles.summaryCaption}>Across all your groups</Text>
            </View>

            <View style={styles.sectionHeading}>
              <View style={styles.sectionTitleRow}>
                <Text style={styles.sectionTitle}>Groups</Text>
                <Text style={styles.groupCount}>{groups.length}</Text>
              </View>
              {groups.length > 0 && (
                <Pressable accessibilityRole="button" onPress={() => openCreateGroup()} style={styles.newGroupButton}>
                  <Text style={styles.newGroupText}>+ New Group</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
        ListEmptyComponent={!isHydrated ? (
          <View style={styles.loading}><ActivityIndicator color="#176B45" /><Text style={styles.emptyText}>Loading your groups…</Text></View>
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="people-outline" size={24} color="#85858E" />
            <Text style={styles.emptyTitle}>No groups yet</Text>
            <Text style={styles.emptyText}>Create a group with friends to start splitting bills.</Text>
            <Pressable accessibilityRole="button" onPress={() => openCreateGroup()} style={styles.emptyCreateButton}>
              <Text style={styles.emptyCreateText}>+ Create Group</Text>
            </Pressable>
          </View>
        )}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scan receipt"
        onPress={() => groups.length ? router.push({ pathname: '/scan', params: { groupId: groups[0].id } }) : openCreateGroup(true)}
        style={[styles.scanButton, { bottom: Math.max(insets.bottom, 12) + 14 }]}
      >
        <Ionicons name="scan-outline" size={20} color="#fff" />
        <Text style={styles.scanLabel}>Scan receipt</Text>
      </Pressable>

      <Modal animationType="slide" transparent visible={isHydrated && !currentUser} onRequestClose={() => undefined}>
        <KeyboardAvoidingView behavior="padding" style={styles.modalBackdrop}>
          <SafeAreaView style={styles.modalSafeArea}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalScroll}>
              <View style={styles.modalCard}>
                <View style={styles.modalIcon}><Ionicons name="person-outline" size={23} color="#176B45" /></View>
                <Text style={styles.modalTitle}>Welcome to KhaataSnap</Text>
                <Text style={styles.modalSubtitle}>Set up your profile to start sharing bills with friends.</Text>
                <Text style={styles.inputLabel}>What's your name?</Text>
                <TextInput autoCapitalize="words" onChangeText={setUserName} placeholder="Your name" placeholderTextColor="#96969E" style={styles.textInput} value={userName} />
                <Text style={styles.inputLabel}>Your UPI ID (optional)</Text>
                <TextInput autoCapitalize="none" autoCorrect={false} onChangeText={setUserUpiId} placeholder="name@okaxis" placeholderTextColor="#96969E" style={styles.textInput} value={userUpiId} />
                {!!formError && <Text style={styles.formError}>{formError}</Text>}
                <Pressable accessibilityRole="button" disabled={saving} onPress={() => void submitProfile()} style={[styles.primaryButton, saving && styles.disabledButton]}>
                  <Text style={styles.primaryButtonText}>{saving ? 'Saving…' : 'Get Started'}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal animationType="slide" transparent visible={createGroupVisible} onRequestClose={() => setCreateGroupVisible(false)}>
        <KeyboardAvoidingView behavior="padding" style={styles.modalBackdrop}>
          <SafeAreaView style={styles.modalSafeArea}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalScroll}>
              <View style={styles.modalCard}>
                <View style={styles.modalTopRow}>
                  <View><Text style={styles.modalTitle}>Create a group</Text><Text style={styles.modalSubtitle}>Add at least one friend to get started.</Text></View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setCreateGroupVisible(false)} style={styles.closeButton}><Ionicons name="close" size={20} color="#55555E" /></Pressable>
                </View>
                <Text style={styles.inputLabel}>Group Name</Text>
                <TextInput autoCapitalize="words" onChangeText={setGroupName} placeholder="Flat 304 or Goa Trip" placeholderTextColor="#96969E" style={styles.textInput} value={groupName} />
                <Text style={styles.inputLabel}>Friends</Text>
                {friends.map((friend, index) => (
                  <View key={`friend-${index}`} style={styles.friendCard}>
                    <TextInput autoCapitalize="words" onChangeText={(value) => updateFriend(index, 'name', value)} placeholder="Friend's name" placeholderTextColor="#96969E" style={styles.textInput} value={friend.name} />
                    <TextInput autoCapitalize="none" autoCorrect={false} onChangeText={(value) => updateFriend(index, 'upiId', value)} placeholder="UPI ID (optional)" placeholderTextColor="#96969E" style={styles.textInput} value={friend.upiId} />
                  </View>
                ))}
                <Pressable accessibilityRole="button" onPress={() => setFriends((rows) => [...rows, emptyFriend()])} style={styles.addFriendButton}>
                  <Text style={styles.addFriendText}>+ Add another friend</Text>
                </Pressable>
                {!!formError && <Text style={styles.formError}>{formError}</Text>}
                <Pressable accessibilityRole="button" disabled={saving} onPress={() => void submitGroup()} style={[styles.primaryButton, saving && styles.disabledButton]}>
                  <Text style={styles.primaryButtonText}>{saving ? 'Saving…' : scanAfterCreate ? 'Create Group & Continue' : 'Create Group'}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal animationType="fade" transparent visible={profileVisible} onRequestClose={() => setProfileVisible(false)}>
        <View style={styles.centeredBackdrop}>
          <View style={styles.profileCard}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setProfileVisible(false)} style={styles.profileClose}><Ionicons name="close" size={20} color="#55555E" /></Pressable>
            <View style={styles.modalIcon}><Ionicons name="person-outline" size={23} color="#176B45" /></View>
            <Text style={styles.modalTitle}>Profile</Text>
            <Text style={styles.modalSubtitle}>{currentUser?.name ?? 'Your profile'}</Text>
            {currentUser?.upiId ? <Text style={styles.profileUpi}>{currentUser.upiId}</Text> : null}
            <View style={styles.profileDivider} />
            <Text style={styles.demoTitle}>Demo data</Text>
            <Text style={styles.modalSubtitle}>Load example groups and bills for a quick walkthrough.</Text>
            <Pressable accessibilityRole="button" onPress={async () => {
              setSaving(true); setFormError('');
              try { await loadDemoData(); setProfileVisible(false); }
              catch { setFormError('Demo data could not be loaded. Please try again.'); }
              finally { setSaving(false); }
            }} disabled={saving} style={[styles.demoButton, saving && styles.disabledButton]}>
              <Text style={styles.demoButtonText}>{saving ? 'Loading…' : 'Load Demo Data'}</Text>
            </Pressable>
            {!!formError && <Text style={styles.formError}>{formError}</Text>}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  content: { paddingHorizontal: 22, paddingTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 28 },
  brandCopy: { flex: 1 },
  brandMark: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#E8F4ED', alignItems: 'center', justifyContent: 'center' },
  brand: { color: '#17171B', fontSize: 15, fontWeight: '700' },
  headerHint: { color: '#777780', fontSize: 12, marginTop: 2 },
  profileButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  pageTitle: { color: '#17171B', fontSize: 29, fontWeight: '700', letterSpacing: -0.6 },
  pageSubtitle: { color: '#777780', fontSize: 14, marginTop: 5, marginBottom: 20 },
  summaryCard: { backgroundColor: '#f5f5f7', borderRadius: 16, padding: 20, marginBottom: 28 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  summaryIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#E5F1E9', alignItems: 'center', justifyContent: 'center' },
  summaryEyebrow: { color: '#686871', fontSize: 11, fontWeight: '700', letterSpacing: 0.9 },
  summaryAmount: { fontSize: 34, fontWeight: '700', letterSpacing: -0.8, marginTop: 17 },
  summaryLabel: { fontSize: 15, fontWeight: '600', marginTop: 3 },
  summaryCaption: { color: '#777780', fontSize: 12, marginTop: 8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { color: '#17171B', fontSize: 19, fontWeight: '700' },
  groupCount: { color: '#686871', fontSize: 12, backgroundColor: '#f5f5f7', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  newGroupButton: { borderRadius: 16, backgroundColor: '#E8F4ED', paddingHorizontal: 12, paddingVertical: 8 },
  newGroupText: { color: '#176B45', fontSize: 12, fontWeight: '700' },
  loading: { minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 9 },
  emptyCard: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f5f7', borderRadius: 16, padding: 26 },
  emptyTitle: { color: '#24242A', fontSize: 15, fontWeight: '700', marginTop: 10 },
  emptyText: { color: '#777780', fontSize: 13, marginTop: 5, textAlign: 'center' },
  emptyCreateButton: { minHeight: 42, backgroundColor: '#176B45', borderRadius: 14, justifyContent: 'center', paddingHorizontal: 17, marginTop: 17 },
  emptyCreateText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  scanButton: { position: 'absolute', right: 20, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#176B45', borderRadius: 27, paddingHorizontal: 19, elevation: 5, shadowColor: '#123A29', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
  scanLabel: { color: '#fff', fontSize: 14, fontWeight: '700' },
  modalBackdrop: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(17, 24, 20, 0.46)' },
  modalSafeArea: { flex: 1, justifyContent: 'center' },
  modalScroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', backgroundColor: '#fff', borderRadius: 22, padding: 22 },
  modalIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F4ED', marginBottom: 15 },
  modalTitle: { color: '#202027', fontSize: 21, fontWeight: '700' },
  modalSubtitle: { color: '#777780', fontSize: 13, lineHeight: 19, marginTop: 5, marginBottom: 16 },
  modalTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#F5F5F7' },
  inputLabel: { color: '#44444D', fontSize: 12, fontWeight: '700', marginTop: 10, marginBottom: 7 },
  textInput: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: '#E4E4E8', backgroundColor: '#FAFAFB', paddingHorizontal: 13, color: '#202027', fontSize: 14, marginBottom: 5 },
  primaryButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#176B45', marginTop: 16 },
  primaryButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  disabledButton: { opacity: 0.55 },
  formError: { color: '#B42318', fontSize: 12, lineHeight: 17, marginTop: 9 },
  friendCard: { backgroundColor: '#F5F5F7', borderRadius: 13, padding: 9, marginBottom: 9 },
  addFriendButton: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 3 },
  addFriendText: { color: '#176B45', fontSize: 13, fontWeight: '700' },
  centeredBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 22, backgroundColor: 'rgba(17, 24, 20, 0.46)' },
  profileCard: { width: '100%', maxWidth: 420, borderRadius: 22, backgroundColor: '#fff', padding: 22 },
  profileClose: { position: 'absolute', right: 15, top: 15, zIndex: 1, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  profileUpi: { color: '#51515A', fontSize: 13, marginTop: -9 },
  profileDivider: { height: 1, backgroundColor: '#ECECF0', marginVertical: 19 },
  demoTitle: { color: '#202027', fontSize: 15, fontWeight: '700' },
  demoButton: { minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F4ED', marginTop: 5 },
  demoButtonText: { color: '#176B45', fontSize: 13, fontWeight: '700' },
});
