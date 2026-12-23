import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { sendJobMessage, useJobMessages } from '@/lib/messages';
import { publicImageUrl } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { timeAgo } from '@/lib/time';

const QUICK_CUSTOMER = ["I'm by the roadside", 'Near the landmark', 'Bring an inner tube'];
const QUICK_OWNER = ['On my way now!', 'Almost there', "I'm at your spot"];

/** Compact per-job chat with 1-tap quick replies and damage/arrival photo upload. */
export function JobChat({ jobId, forOwner }: { jobId: number; forOwner?: boolean }) {
  const t = useTheme();
  const { session } = useAuth();
  const userId = session?.user.id;
  const { messages } = useJobMessages(jobId);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteReason, setQuoteReason] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const presets = forOwner ? QUICK_OWNER : QUICK_CUSTOMER;

  const send = async (body?: string, imageUri?: string, mimeType?: string | null) => {
    if (!userId || sending) return;
    setError(null);
    setSending(true);
    try {
      await sendJobMessage({ jobId, userId, body, imageUri, mimeType });
      if (!imageUri) setText('');
      haptic.tap();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setSending(false);
    }
  };

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!res.canceled && res.assets[0]) {
      await send(undefined, res.assets[0].uri, res.assets[0].mimeType);
    }
  };

  return (
    <View style={[styles.wrap, { borderColor: t.border, backgroundColor: t.surface }]}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.header}
      >
        <Ionicons name="chatbubbles-outline" size={18} color={t.accent} />
        <Text style={[styles.title, { color: t.text }]}>
          Messages {messages.length > 0 ? `(${messages.length})` : ''}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={t.muted} />
      </Pressable>

      {open && (
        <View style={styles.body}>
          {messages.length === 0 ? (
            <Text style={[styles.empty, { color: t.muted }]}>
              {forOwner ? 'Send a quick update or ask for a photo.' : 'Send a message or photo of your tire/issue.'}
            </Text>
          ) : (
            <View style={styles.list}>
              {messages.map((m) => {
                const mine = m.sender_id === userId;
                const quoteMatch = m.body?.match(/^\[QUOTE:(\d+(?:\.\d{1,2})?)\]\s*(.*)$/);
                if (quoteMatch) {
                  const amount = quoteMatch[1];
                  const reason = quoteMatch[2] || 'Extra parts or repair adjustment';
                  return (
                    <View
                      key={m.id}
                      style={[styles.quoteCard, { backgroundColor: t.tints.amber.bg, borderColor: t.sun }]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons name="pricetag" size={15} color={t.tints.amber.fg} />
                        <Text style={{ color: t.tints.amber.fg, fontSize: 12, fontWeight: '800' }}>
                          UPDATED QUOTE · ₱{amount}
                        </Text>
                      </View>
                      <Text style={{ color: t.text, fontSize: 13.5, lineHeight: 19 }}>{reason}</Text>
                      {!forOwner && !mine && (
                        <Pressable
                          disabled={sending}
                          onPress={() => send(`Approved updated quote: ₱${amount}`)}
                          style={[styles.approveQuoteBtn, { backgroundColor: t.primary }]}
                        >
                          <Ionicons name="checkmark" size={15} color={t.onPrimary} />
                          <Text style={{ color: t.onPrimary, fontSize: 12.5, fontWeight: '800' }}>
                            Approve ₱{amount}
                          </Text>
                        </Pressable>
                      )}
                      <Text style={{ color: t.muted, fontSize: 10 }}>{timeAgo(m.created_at)}</Text>
                    </View>
                  );
                }
                return (
                  <View
                    key={m.id}
                    style={[
                      styles.bubble,
                      mine
                        ? { alignSelf: 'flex-end', backgroundColor: t.primary }
                        : { alignSelf: 'flex-start', backgroundColor: t.card, borderColor: t.border, borderWidth: 1 },
                    ]}
                  >
                    {m.image_path && (
                      <Image source={{ uri: publicImageUrl(m.image_path) }} style={styles.photo} contentFit="cover" />
                    )}
                    {m.body && (
                      <Text style={{ color: mine ? t.onPrimary : t.text, fontSize: 14, lineHeight: 19 }}>{m.body}</Text>
                    )}
                    <Text style={{ color: mine ? t.onPrimary : t.muted, fontSize: 10, opacity: 0.75, marginTop: 2 }}>
                      {timeAgo(m.created_at)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {forOwner && (
              <Pressable
                onPress={() => setQuoteOpen((v) => !v)}
                style={[styles.chip, { backgroundColor: t.tints.amber.bg, borderColor: t.sun }]}
              >
                <Text style={{ color: t.tints.amber.fg, fontSize: 12, fontWeight: '800' }}>
                  {quoteOpen ? 'Close quote' : '+ Update quote'}
                </Text>
              </Pressable>
            )}
            {presets.map((p) => (
              <Pressable
                key={p}
                onPress={() => send(p)}
                disabled={sending}
                style={[styles.chip, { backgroundColor: t.card, borderColor: t.border }]}
              >
                <Text style={{ color: t.accent, fontSize: 12, fontWeight: '700' }}>{p}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {quoteOpen && forOwner && (
            <View style={[styles.quoteForm, { backgroundColor: t.card, borderColor: t.border }]}>
              <Text style={{ color: t.text, fontSize: 12.5, fontWeight: '800' }}>Send updated quote (₱)</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={quoteAmount}
                  onChangeText={setQuoteAmount}
                  placeholder="₱350"
                  placeholderTextColor={t.muted}
                  keyboardType="numeric"
                  style={[styles.quoteInput, { width: 88, borderColor: t.border, color: t.text, backgroundColor: t.surface }]}
                />
                <TextInput
                  value={quoteReason}
                  onChangeText={setQuoteReason}
                  placeholder="Reason (e.g. Needs new 17&quot; tube)"
                  placeholderTextColor={t.muted}
                  style={[styles.quoteInput, { flex: 1, borderColor: t.border, color: t.text, backgroundColor: t.surface }]}
                />
              </View>
              <Pressable
                disabled={sending || !/^\d+(\.\d{1,2})?$/.test(quoteAmount.trim())}
                onPress={async () => {
                  const amt = quoteAmount.trim();
                  if (!/^\d+(\.\d{1,2})?$/.test(amt)) return;
                  await send(`[QUOTE:${amt}] ${quoteReason.trim() || 'Updated repair quote'}`);
                  setQuoteAmount('');
                  setQuoteReason('');
                  setQuoteOpen(false);
                }}
                style={[
                  styles.approveQuoteBtn,
                  { backgroundColor: /^\d+(\.\d{1,2})?$/.test(quoteAmount.trim()) ? t.primary : t.border },
                ]}
              >
                <Text style={{ color: t.onPrimary, fontSize: 12.5, fontWeight: '800' }}>Send quote to customer</Text>
              </Pressable>
            </View>
          )}

          {error && <Text style={{ color: t.danger, fontSize: 12 }}>{error}</Text>}

          <View style={styles.inputRow}>
            <Pressable
              onPress={pickPhoto}
              disabled={sending}
              accessibilityLabel="Send photo"
              style={[styles.iconBtn, { backgroundColor: t.card, borderColor: t.border }]}
            >
              <Ionicons name="camera-outline" size={20} color={t.accent} />
            </Pressable>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Write a message…"
              placeholderTextColor={t.muted}
              maxLength={300}
              style={[styles.input, { backgroundColor: t.card, borderColor: t.border, color: t.text }]}
              returnKeyType="send"
              onSubmitEditing={() => text.trim() && send(text)}
            />
            <Pressable
              onPress={() => text.trim() && send(text)}
              disabled={sending || !text.trim()}
              accessibilityLabel="Send message"
              style={[styles.sendBtn, { backgroundColor: text.trim() ? t.primary : t.border }]}
            >
              {sending ? (
                <ActivityIndicator size="small" color={t.onPrimary} />
              ) : (
                <Ionicons name="send" size={16} color={t.onPrimary} />
              )}
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  title: { flex: 1, fontSize: 14, fontWeight: '800' },
  body: { padding: 12, paddingTop: 0, gap: 10 },
  empty: { fontSize: 13, lineHeight: 18 },
  list: { gap: 8 },
  bubble: { maxWidth: '84%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  photo: { width: 180, height: 140, borderRadius: 10, marginBottom: 4 },
  chips: { gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 1 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, height: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, fontSize: 14 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  quoteCard: { borderRadius: 14, borderWidth: 1, padding: 10, gap: 6 },
  approveQuoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  quoteForm: { borderRadius: 14, borderWidth: 1, padding: 10, gap: 8 },
  quoteInput: { height: 38, borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, fontSize: 13.5 },
});
