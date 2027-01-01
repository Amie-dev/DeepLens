import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useApp } from '@/contexts/AppContext';
import {
  createChat,
  generateLocalId,
  getChat,
  listMessages,
  saveMessage,
  type SearchModeId,
  updateChatModeAndModel,
  updateChatTitle,
} from '@/db/queries';
import { getSearchMode, SEARCH_MODES } from '@/ai/groups';
import { getModelLabel } from '@/ai/models';
import { generateChatTitle } from '@/ai/openrouter';
import { getApiKey } from '@/security/keys';
import { runSearchAgent } from '@/ai/graph/runner';
import type { AttachedFileItem } from '@/ai/tools/extra-tools';
import type {
  ChatMessagePart,
  ExtremeEventPart,
  RichCardData,
  SourceItem,
  ToolEventPart,
} from '@/ai/graph/types';
import { MarkdownView } from './MarkdownView';
import { ExtremeProgress } from './ExtremeProgress';
import { RichToolCard } from './RichToolCards';
import { ModelPickerModal, ModePickerModal } from './Pickers';
import { ProgressiveBlurHeader } from './motion/ProgressiveBlurHeader';
import { MomentumDeck } from './motion/MomentumDeck';
import { OriginMenu, type OriginRect } from './motion/OriginMenu';
import { useIsland } from './motion/DynamicIslandToast';

interface UIMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  parts: ChatMessagePart[];
  sources: SourceItem[];
  extremeEvents: ExtremeEventPart[];
  toolEvents: ToolEventPart[];
  richCards: RichCardData[];
  images?: string[];
  model?: string;
  completionTime?: number;
  totalTokens?: number;
  isStreaming?: boolean;
}

const STARTER_PROMPTS: Array<{ label: string; mode: SearchModeId; query: string }> = [
  { label: 'Deep Research', mode: 'extreme', query: 'Compare React Native vs Flutter for AI apps in 2026' },
  { label: 'Web Search', mode: 'web', query: 'Latest open-source AI model releases this week' },
  { label: 'GitHub', mode: 'github', query: 'Best LangGraph JavaScript agent repositories' },
  { label: 'Crypto', mode: 'crypto', query: 'Bitcoin and Solana current price and 24h trend' },
];

export function ChatScreen({
  initialChatId,
  initialPrompt,
  initialMode,
}: {
  initialChatId?: string;
  initialPrompt?: string;
  initialMode?: SearchModeId;
}) {
  const { colors, defaultModel, extremeModel, hasOpenRouterKey, refreshKeyStatus } = useApp();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { showIsland } = useIsland();

  const [chatId, setChatId] = useState<string | null>(initialChatId ?? null);
  const [chatTitle, setChatTitle] = useState<string>('DeepLens');
  const [mode, setMode] = useState<SearchModeId>(initialMode ?? 'web');
  const [model, setModel] = useState<string>(defaultModel);
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState(initialPrompt ?? '');
  const [attachedFiles, setAttachedFiles] = useState<AttachedFileItem[]>([]);
  const [attachedImages, setAttachedImages] = useState<Array<{ id: string; name: string; dataUrl: string }>>([]);
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [autoRouteInfo, setAutoRouteInfo] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [loadingChat, setLoadingChat] = useState(Boolean(initialChatId));
  const [showModePicker, setShowModePicker] = useState(false);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [renameVisible, setRenameVisible] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuOrigin, setMenuOrigin] = useState<OriginRect | null>(null);
  const menuBtnRef = useRef<React.ComponentRef<typeof View>>(null);

  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<FlatList<UIMessage>>(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    refreshKeyStatus();
  }, [refreshKeyStatus]);

  useEffect(() => {
    if (!initialChatId) {
      setModel(mode === 'extreme' ? extremeModel : defaultModel);
    }
  }, [defaultModel, extremeModel, initialChatId, mode]);

  // Load existing chat from SQLite
  useEffect(() => {
    if (!initialChatId) return;
    let active = true;
    (async () => {
      try {
        const [chatRow, msgRows] = await Promise.all([
          getChat(initialChatId),
          listMessages(initialChatId),
        ]);
        if (!active) return;
        if (chatRow) {
          setChatId(chatRow.id);
          setChatTitle(chatRow.title);
          setMode(chatRow.mode);
          setModel(chatRow.model);
        }
        const hydrated: UIMessage[] = msgRows
          .filter((r) => r.role === 'user' || r.role === 'assistant')
          .map((r) => {
            let parsedParts: ChatMessagePart[] = [];
            try {
              parsedParts = JSON.parse(r.parts_json) as ChatMessagePart[];
            } catch {
              parsedParts = [];
            }
            const sources = parsedParts
              .filter((p) => p.type === 'sources' && p.sources)
              .flatMap((p) => p.sources || []);
            const extremeEvents = parsedParts
              .filter((p) => p.type === 'extreme' && p.extreme)
              .map((p) => p.extreme!);
            const toolEvents = parsedParts
              .filter((p) => p.type === 'tool' && p.tool)
              .map((p) => p.tool!);
            const richCards = parsedParts
              .filter((p) => p.type === 'rich' && p.rich)
              .map((p) => p.rich!);
            return {
              id: r.id,
              role: r.role as 'user' | 'assistant',
              content: r.content,
              parts: parsedParts,
              sources,
              extremeEvents,
              toolEvents,
              richCards,
              model: r.model ?? undefined,
              completionTime: r.completion_time ?? undefined,
              totalTokens: r.total_tokens ?? undefined,
            };
          });
        setMessages(hydrated);
      } finally {
        if (active) setLoadingChat(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialChatId]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsRunning(false);
  }, []);

  const handleNewChat = useCallback(() => {
    handleStop();
    setChatId(null);
    setChatTitle('DeepLens');
    setMessages([]);
    setAttachedFiles([]);
    setAttachedImages([]);
    setFollowUps([]);
    setAutoRouteInfo(null);
    setInput('');
  }, [handleStop]);

  const handleAttachFile = useCallback(async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'text/*', 'application/json', 'text/csv', 'application/xml'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      const fileRes = await fetch(asset.uri);
      if (asset.mimeType?.startsWith('image/')) {
        const blob = await fileRes.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read image'));
          reader.readAsDataURL(blob);
        });
        setAttachedImages((prev) => [...prev, { id: generateLocalId('img'), name: asset.name, dataUrl }]);
        return;
      }
      const text = await fileRes.text();
      setAttachedFiles((prev) => [
        ...prev,
        {
          id: generateLocalId('file'),
          name: asset.name,
          mimeType: asset.mimeType || 'text/plain',
          content: text.slice(0, 60000),
          size: asset.size,
        },
      ]);
    } catch {
      Alert.alert('Attachment Error', 'Could not read that file. Supported: Images, TXT, MD, CSV, JSON, code files.');
    }
  }, []);

  const handleExportChat = useCallback(async () => {
    if (messages.length === 0) return;
    const md = [
      `# ${chatTitle}`,
      '',
      ...messages.map((m) =>
        m.role === 'user' ? `## You\n\n${m.content}\n` : `## DeepLens (${m.model || model})\n\n${m.content}\n`,
      ),
    ].join('\n---\n\n');
    await Share.share({ message: md, title: `${chatTitle}.md` });
  }, [chatTitle, messages, model]);

  const handleSend = useCallback(
    async (overrideText?: string, overrideMode?: SearchModeId, baseMessagesOverride?: UIMessage[]) => {
      const text = (overrideText ?? input).trim();
      if (!text || isRunning) return;

      const activeMode = overrideMode ?? mode;
      if (overrideMode) setMode(overrideMode);

      const orKey = await getApiKey('openrouter');
      if (!orKey) {
        Alert.alert(
          'OpenRouter Key Required',
          'This app uses a BYOK model. Add your OpenRouter API key in Settings to start searching.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => router.push('/(tabs)/settings') },
          ],
        );
        return;
      }

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const filesForTurn = [...attachedFiles];
      const imagesForTurn = attachedImages.map((img) => img.dataUrl);
      setInput('');
      setAttachedImages([]);
      setFollowUps([]);
      setAutoRouteInfo(null);
      setIsRunning(true);

      let activeChatId = chatId;
      const isNewChat = !activeChatId;
      if (!activeChatId) {
        const created = await createChat({
          title: text.slice(0, 48),
          mode: activeMode,
          model,
        });
        activeChatId = created.id;
        setChatId(created.id);
        setChatTitle(created.title);
      } else {
        await updateChatModeAndModel(activeChatId, activeMode, model);
      }

      const userMsgId = generateLocalId('msg');
      const assistantMsgId = generateLocalId('msg');

      const userMsg: UIMessage = {
        id: userMsgId,
        role: 'user',
        content: text,
        parts: [{ type: 'text', text }],
        sources: [],
        extremeEvents: [],
        toolEvents: [],
        richCards: [],
        images: imagesForTurn.length > 0 ? imagesForTurn : undefined,
      };

      const placeholderAssistant: UIMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        parts: [],
        sources: [],
        extremeEvents: [],
        toolEvents: [],
        richCards: [],
        model,
        isStreaming: true,
      };

      const priorMessages = baseMessagesOverride ?? messages;
      const history = [...priorMessages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
        images: m.images,
      }));

      setMessages([...priorMessages, userMsg, placeholderAssistant]);

      await saveMessage({
        id: userMsgId,
        chat_id: activeChatId,
        role: 'user',
        content: text,
        parts_json: JSON.stringify(userMsg.parts),
        attachments_json: '[]',
        model: null,
        input_tokens: null,
        output_tokens: null,
        total_tokens: null,
        completion_time: null,
      });

      if (isNewChat) {
        void generateChatTitle({ apiKey: orKey, model, userMessage: text }).then(async (title) => {
          if (activeChatId) {
            await updateChatTitle(activeChatId, title);
            setChatTitle(title);
          }
        });
      }

      const controller = new AbortController();
      abortRef.current = controller;

      const collectedParts: ChatMessagePart[] = [];
      let latestSources: SourceItem[] = [];
      let latestExtreme: ExtremeEventPart[] = [];
      let latestTools: ToolEventPart[] = [];
      let latestRich: RichCardData[] = [];
      let streamedText = '';

      const updateAssistant = (patch: Partial<UIMessage>) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, ...patch } : m)),
        );
      };

      await runSearchAgent({
        mode: activeMode,
        model,
        history,
        attachedFiles: filesForTurn,
        signal: controller.signal,
        onEvent: (event) => {
          if (event.type === 'auto_routed') {
            setAutoRouteInfo(`${event.route} → ${getModelLabel(event.model)}`);
            updateAssistant({ model: event.model });
          } else if (event.type === 'follow_ups') {
            setFollowUps(event.questions);
          } else if (event.type === 'extreme') {
            latestExtreme = [...latestExtreme, event.data];
            collectedParts.push({ type: 'extreme', extreme: event.data });
            updateAssistant({ extremeEvents: latestExtreme });
          } else if (event.type === 'tool') {
            const idx = latestTools.findIndex((t) => t.id === event.data.id);
            if (idx >= 0) {
              latestTools = latestTools.map((t, i) => (i === idx ? event.data : t));
            } else {
              latestTools = [...latestTools, event.data];
            }
            updateAssistant({ toolEvents: latestTools });
          } else if (event.type === 'rich') {
            latestRich = [...latestRich, event.data];
            updateAssistant({ richCards: latestRich });
          } else if (event.type === 'sources') {
            latestSources = event.sources;
            updateAssistant({ sources: latestSources });
          } else if (event.type === 'text_delta') {
            streamedText += event.text;
            updateAssistant({ content: streamedText });
          } else if (event.type === 'text_replace') {
            streamedText = event.text;
            updateAssistant({ content: streamedText });
          } else if (event.type === 'finish') {
            if (activeMode === 'extreme') {
              showIsland({
                title: 'Research Complete',
                subtitle: `${event.sources.length} sources synthesized`,
                icon: 'flash',
                tone: 'success',
                durationMs: 3200,
              });
            }
            const finalParts: ChatMessagePart[] = [
              ...collectedParts,
              ...latestTools.map((tool): ChatMessagePart => ({ type: 'tool', tool })),
              ...latestRich.map((rich): ChatMessagePart => ({ type: 'rich', rich })),
              ...(event.sources.length > 0
                ? [{ type: 'sources' as const, sources: event.sources }]
                : []),
              { type: 'text', text: event.content },
            ];
            updateAssistant({
              content: event.content,
              sources: event.sources,
              parts: finalParts,
              completionTime: event.completionTime,
              totalTokens: event.totalTokens,
              isStreaming: false,
            });
            void saveMessage({
              id: assistantMsgId,
              chat_id: activeChatId!,
              role: 'assistant',
              content: event.content,
              parts_json: JSON.stringify(finalParts),
              attachments_json: '[]',
              model,
              input_tokens: event.inputTokens ?? null,
              output_tokens: event.outputTokens ?? null,
              total_tokens: event.totalTokens ?? null,
              completion_time: event.completionTime,
            });
          } else if (event.type === 'error') {
            updateAssistant({
              content: `**Error:** ${event.message}`,
              isStreaming: false,
            });
            void saveMessage({
              id: assistantMsgId,
              chat_id: activeChatId!,
              role: 'assistant',
              content: `**Error:** ${event.message}`,
              parts_json: JSON.stringify([{ type: 'error', error: event.message }]),
              attachments_json: '[]',
              model,
              input_tokens: null,
              output_tokens: null,
              total_tokens: null,
              completion_time: null,
            });
          }
        },
      });

      abortRef.current = null;
      setIsRunning(false);
    },
    [attachedFiles, attachedImages, chatId, input, isRunning, messages, mode, model],
  );

  const activeModeCfg = getSearchMode(mode);

  const renderMessage = ({ item, index }: { item: UIMessage; index: number }) => {
    if (item.role === 'user') {
      return (
        <View style={styles.userRow}>
          <View style={[styles.userBubble, { backgroundColor: colors.userBubble }]}>
            {item.images && item.images.length > 0 && (
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                {item.images.map((uri, i) => (
                  <Image
                    key={i}
                    source={{ uri }}
                    style={{ width: 90, height: 90, borderRadius: 8 }}
                  />
                ))}
              </View>
            )}
            <Text selectable style={[styles.userText, { color: colors.userBubbleText }]}>
              {item.content}
            </Text>
          </View>
          {!isRunning && (
            <Pressable
              onPress={() => {
                setInput(item.content);
              }}
              style={{ marginTop: 4, paddingHorizontal: 4 }}
            >
              <Text style={{ fontSize: 11, color: colors.textMuted }}>Edit</Text>
            </Pressable>
          )}
        </View>
      );
    }

    return (
      <View style={styles.assistantBlock}>
        {/* Tool activity chips */}
        {item.toolEvents.length > 0 && (
          <View style={styles.toolList}>
            {item.toolEvents.map((t) => (
              <View
                key={t.id}
                style={[
                  styles.toolChip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                {t.status === 'running' ? (
                  <ActivityIndicator size="small" color={colors.textSecondary} />
                ) : (
                  <Ionicons
                    name={t.status === 'error' ? 'alert-circle' : 'checkmark-circle'}
                    size={14}
                    color={t.status === 'error' ? colors.danger : colors.success}
                  />
                )}
                <Text style={[styles.toolChipText, { color: colors.textSecondary }]} numberOfLines={1}>
                  {t.toolName.replace(/_/g, ' ')}
                  {t.summary ? ` • ${t.summary}` : t.query ? ` • ${t.query}` : ''}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Rich interactive cards (Weather, Stock, Crypto, Code Sandbox, Canvas) */}
        {item.richCards.length > 0 && (
          <View style={{ gap: 8 }}>
            {item.richCards.map((card, ci) => (
              <RichToolCard key={ci} card={card} />
            ))}
          </View>
        )}

        {/* Extreme Search live LangGraph timeline */}
        {item.extremeEvents.length > 0 && (
          <ExtremeProgress events={item.extremeEvents} isRunning={item.isStreaming} />
        )}

        {/* Sources horizontal strip */}
        {item.sources.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sourcesScroll}
          >
            {item.sources.slice(0, 10).map((src, idx) => (
              <Pressable
                key={`${src.url}_${idx}`}
                onPress={() => {
                  void WebBrowser.openBrowserAsync(src.url);
                }}
                style={[
                  styles.sourceCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.sourceTitle, { color: colors.text }]} numberOfLines={2}>
                  {src.title}
                </Text>
                <Text style={[styles.sourceDomain, { color: colors.textMuted }]} numberOfLines={1}>
                  {src.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {/* Answer markdown */}
        {item.content ? (
          <MarkdownView content={item.content} />
        ) : item.isStreaming ? (
          <View style={styles.thinkingRow}>
            <ActivityIndicator size="small" color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 13 }}>
              {mode === 'extreme' ? 'Researching with LangGraph...' : 'Thinking...'}
            </Text>
          </View>
        ) : null}

        {/* Assistant actions */}
        {!item.isStreaming && item.content ? (
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => {
                void Clipboard.setStringAsync(item.content);
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              }}
              style={styles.actionBtn}
            >
              <Ionicons name="copy-outline" size={14} color={colors.textMuted} />
              <Text style={[styles.actionText, { color: colors.textMuted }]}>Copy</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                void Share.share({ message: item.content });
              }}
              style={styles.actionBtn}
            >
              <Ionicons name="share-outline" size={14} color={colors.textMuted} />
              <Text style={[styles.actionText, { color: colors.textMuted }]}>Share</Text>
            </Pressable>
            {index === messages.length - 1 && (
              <Pressable
                onPress={() => {
                  const prevUser = [...messages.slice(0, index)]
                    .reverse()
                    .find((m) => m.role === 'user');
                  if (prevUser) {
                    const base = messages.slice(0, messages.lastIndexOf(prevUser));
                    void handleSend(prevUser.content, mode, base);
                  }
                }}
                style={styles.actionBtn}
              >
                <Ionicons name="refresh-outline" size={14} color={colors.textMuted} />
                <Text style={[styles.actionText, { color: colors.textMuted }]}>Retry</Text>
              </Pressable>
            )}
            {item.completionTime !== undefined && (
              <Text style={[styles.metaText, { color: colors.textMuted }]}>
                {item.completionTime.toFixed(1)}s
                {item.totalTokens ? ` • ${item.totalTokens} tok` : ''}
                {item.model ? ` • ${getModelLabel(item.model)}` : ''}
              </Text>
            )}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      {/* Progressive blur overlay near top edge */}
      <ProgressiveBlurHeader height={insets.top + 56} />

      {/* Header */}
      <View
        style={[
          styles.header,
          {
            borderBottomColor: colors.borderSubtle,
            paddingTop: Math.max(10, insets.top + 6),
            zIndex: 10,
          },
        ]}
      >
        {initialChatId && (
          <Pressable
            onPress={() => router.back()}
            style={{ paddingRight: 8, paddingVertical: 4 }}
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
        )}
        <Pressable
          style={{ flex: 1 }}
          onPress={() => {
            if (chatId) {
              setRenameDraft(chatTitle);
              setRenameVisible(true);
            }
          }}
        >
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
            {chatTitle}
          </Text>
        </Pressable>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setShowModelPicker(true)}
            style={[
              styles.headerChip,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.headerChipText, { color: colors.textSecondary }]} numberOfLines={1}>
              {getModelLabel(model)}
            </Text>
          </Pressable>
          <View ref={menuBtnRef} collapsable={false}>
            <Pressable
              onPress={() => {
                menuBtnRef.current?.measureInWindow((x: number, y: number, width: number, height: number) => {
                  setMenuOrigin({ x, y, width, height });
                  setMenuOpen(true);
                });
              }}
              style={styles.iconBtn}
            >
              <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
            </Pressable>
          </View>
          <Pressable onPress={handleNewChat} style={styles.iconBtn}>
            <Ionicons name="create-outline" size={20} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {/* Missing OpenRouter key banner */}
      {!hasOpenRouterKey && (
        <Pressable
          onPress={() => router.push('/(tabs)/settings')}
          style={[
            styles.banner,
            { backgroundColor: colors.warningSoft, borderColor: colors.warning },
          ]}
        >
          <Ionicons name="key-outline" size={16} color={colors.warning} />
          <Text style={[styles.bannerText, { color: colors.text }]}>
            Add your OpenRouter & Firecrawl BYOK keys in Settings to begin →
          </Text>
        </Pressable>
      )}

      {/* Body */}
      {loadingChat ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.textSecondary} />
        </View>
      ) : messages.length === 0 ? (
        <ScrollView contentContainerStyle={styles.emptyWrap} keyboardShouldPersistTaps="handled">
          <Image
            source={require('../../assets/icon.png')}
            style={{ width: 64, height: 64, borderRadius: 16 }}
          />
          <Text style={[styles.heroTitle, { color: colors.text }]}>DeepLens</Text>
          <Text style={[styles.heroSub, { color: colors.textMuted }]}>
            Standalone AI Research • LangGraph • OpenRouter BYOK • SQLite
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.modePills}
          >
            {SEARCH_MODES.slice(0, 10).map((m) => {
              const active = m.id === mode;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setMode(m.id)}
                  style={[
                    styles.modePill,
                    {
                      backgroundColor: active ? colors.accent : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={m.icon as keyof typeof Ionicons.glyphMap}
                    size={14}
                    color={active ? colors.accentText : m.accentColor || colors.textSecondary}
                  />
                  <Text
                    style={{
                      color: active ? colors.accentText : colors.textSecondary,
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    {m.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <MomentumDeck
            items={STARTER_PROMPTS}
            onSelect={(s) => {
              void handleSend(s.query, s.mode as SearchModeId);
            }}
          />
        </ScrollView>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onContentSizeChange={() => {
            if (isRunning) listRef.current?.scrollToEnd({ animated: true });
          }}
        />
      )}

      {/* Composer */}
      <View
        style={[
          styles.composerWrap,
          {
            backgroundColor: colors.background,
            borderTopColor: colors.borderSubtle,
            paddingBottom:
              keyboardVisible
                ? 8
                : initialChatId
                  ? Math.max(8, insets.bottom)
                  : Math.max(82, insets.bottom + 76),
          },
        ]}
      >
        {autoRouteInfo && (
          <Text style={{ fontSize: 11, color: colors.textMuted, marginBottom: 6, marginLeft: 4 }}>
            Auto-routed: {autoRouteInfo}
          </Text>
        )}

        {followUps.length > 0 && !isRunning && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, paddingBottom: 8 }}
          >
            {followUps.map((q, idx) => (
              <Pressable
                key={idx}
                onPress={() => {
                  void handleSend(q);
                }}
                style={[
                  styles.followChip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={{ color: colors.textSecondary, fontSize: 12 }} numberOfLines={1}>
                  {q}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {(attachedFiles.length > 0 || attachedImages.length > 0) && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, paddingBottom: 8 }}
          >
            {attachedImages.map((img) => (
              <Pressable
                key={img.id}
                onPress={() => setAttachedImages((prev) => prev.filter((x) => x.id !== img.id))}
                style={[
                  styles.fileChip,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Image source={{ uri: img.dataUrl }} style={{ width: 16, height: 16, borderRadius: 4 }} />
                <Text style={{ color: colors.text, fontSize: 11 }} numberOfLines={1}>
                  {img.name}
                </Text>
                <Ionicons name="close" size={12} color={colors.textMuted} />
              </Pressable>
            ))}
            {attachedFiles.map((f) => (
              <Pressable
                key={f.id}
                onPress={() => setAttachedFiles((prev) => prev.filter((x) => x.id !== f.id))}
                style={[
                  styles.fileChip,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons name="document-text-outline" size={12} color={colors.textSecondary} />
                <Text style={{ color: colors.text, fontSize: 11 }} numberOfLines={1}>
                  {f.name}
                </Text>
                <Ionicons name="close" size={12} color={colors.textMuted} />
              </Pressable>
            ))}
          </ScrollView>
        )}

        <View
          style={[
            styles.composerBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={`Ask anything (${activeModeCfg.label} mode)...`}
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { color: colors.text }]}
            multiline
            maxLength={4000}
            returnKeyType="send"
            blurOnSubmit={false}
          />
          <View style={styles.composerBottom}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Pressable
                onPress={() => setShowModePicker(true)}
                style={[
                  styles.modeBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons
                  name={activeModeCfg.icon as keyof typeof Ionicons.glyphMap}
                  size={14}
                  color={activeModeCfg.accentColor || colors.text}
                />
                <Text style={[styles.modeBtnText, { color: colors.text }]}>
                  {activeModeCfg.shortLabel}
                </Text>
                <Ionicons name="chevron-down" size={12} color={colors.textMuted} />
              </Pressable>
              <Pressable
                onPress={() => {
                  void handleAttachFile();
                }}
                style={[
                  styles.attachBtn,
                  { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                ]}
              >
                <Ionicons name="attach" size={16} color={colors.textSecondary} />
              </Pressable>
            </View>

            {isRunning ? (
              <Pressable
                onPress={handleStop}
                style={[styles.sendBtn, { backgroundColor: colors.danger }]}
              >
                <Ionicons name="stop" size={16} color="#FFFFFF" />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => {
                  void handleSend();
                }}
                disabled={!input.trim()}
                style={[
                  styles.sendBtn,
                  {
                    backgroundColor: input.trim() ? colors.accent : colors.surfaceHover,
                  },
                ]}
              >
                <Ionicons
                  name="arrow-up"
                  size={18}
                  color={input.trim() ? colors.accentText : colors.textMuted}
                />
              </Pressable>
            )}
          </View>
        </View>
      </View>

      <OriginMenu
        visible={menuOpen}
        origin={menuOrigin}
        onClose={() => setMenuOpen(false)}
      >
        <Pressable
          onPress={() => {
            setMenuOpen(false);
            setShowModelPicker(true);
          }}
          style={styles.menuRow}
        >
          <Ionicons name="sparkles-outline" size={18} color={colors.text} />
          <Text style={[styles.menuText, { color: colors.text }]}>Switch Model</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setMenuOpen(false);
            setShowModePicker(true);
          }}
          style={styles.menuRow}
        >
          <Ionicons name="compass-outline" size={18} color={colors.text} />
          <Text style={[styles.menuText, { color: colors.text }]}>Search Mode</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setMenuOpen(false);
            void handleExportChat().then(() => {
              if (messages.length > 0) {
                showIsland({
                  title: 'Chat Exported',
                  subtitle: chatTitle,
                  icon: 'share-outline',
                  tone: 'info',
                });
              }
            });
          }}
          style={styles.menuRow}
        >
          <Ionicons name="share-outline" size={18} color={colors.text} />
          <Text style={[styles.menuText, { color: colors.text }]}>Export Markdown</Text>
        </Pressable>
        {chatId && (
          <Pressable
            onPress={() => {
              setMenuOpen(false);
              setRenameDraft(chatTitle);
              setRenameVisible(true);
            }}
            style={styles.menuRow}
          >
            <Ionicons name="pencil-outline" size={18} color={colors.text} />
            <Text style={[styles.menuText, { color: colors.text }]}>Rename Chat</Text>
          </Pressable>
        )}
      </OriginMenu>
      <ModePickerModal
        visible={showModePicker}
        selected={mode}
        onSelect={(m) => setMode(m)}
        onClose={() => setShowModePicker(false)}
      />
      <ModelPickerModal
        visible={showModelPicker}
        selected={model}
        onSelect={(m) => setModel(m)}
        onClose={() => setShowModelPicker(false)}
      />
      <Modal
        visible={renameVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameVisible(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 24 }}
          onPress={() => setRenameVisible(false)}
        >
          <Pressable
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 14,
              padding: 16,
              gap: 12,
            }}
            onPress={() => { }}
          >
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>Rename Search</Text>
            <TextInput
              value={renameDraft}
              onChangeText={setRenameDraft}
              style={{
                color: colors.text,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                fontSize: 14,
              }}
              autoFocus
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <Pressable onPress={() => setRenameVisible(false)} style={{ padding: 8 }}>
                <Text style={{ color: colors.textMuted }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (chatId && renameDraft.trim()) {
                    await updateChatTitle(chatId, renameDraft.trim());
                    setChatTitle(renameDraft.trim());
                  }
                  setRenameVisible(false);
                }}
                style={{
                  backgroundColor: colors.accent,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 8,
                }}
              >
                <Text style={{ color: colors.accentText, fontWeight: '700' }}>Save</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerTitle: { fontSize: 17, fontWeight: '700', flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: 140,
  },
  headerChipText: { fontSize: 12, fontWeight: '600' },
  iconBtn: { padding: 4 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  bannerText: { fontSize: 12, fontWeight: '500', flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyWrap: { padding: 20, alignItems: 'center', gap: 16, paddingTop: 48 },
  heroTitle: { fontSize: 36, fontWeight: '800', letterSpacing: -1 },
  heroSub: { fontSize: 12, textAlign: 'center' },
  modePills: { gap: 8, paddingVertical: 4 },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  starterGrid: { width: '100%', gap: 10, marginTop: 8 },
  starterCard: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 4 },
  starterLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  starterQuery: { fontSize: 14, fontWeight: '500' },
  listContent: { padding: 14, gap: 18, paddingBottom: 24 },
  userRow: { alignItems: 'flex-end' },
  userBubble: { maxWidth: '86%', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  userText: { fontSize: 15, lineHeight: 21 },
  assistantBlock: { gap: 10 },
  toolList: { gap: 6 },
  toolChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  toolChipText: { fontSize: 12, flex: 1 },
  sourcesScroll: { gap: 8, paddingBottom: 2 },
  sourceCard: { width: 170, borderRadius: 10, borderWidth: 1, padding: 10, gap: 4 },
  sourceTitle: { fontSize: 12, fontWeight: '600', lineHeight: 16 },
  sourceDomain: { fontSize: 11 },
  thinkingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 2, flexWrap: 'wrap' },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontSize: 12 },
  metaText: { fontSize: 11, marginLeft: 'auto' },
  composerWrap: { padding: 12, borderTopWidth: 1 },
  composerBox: { borderRadius: 16, borderWidth: 1, padding: 10, gap: 8 },
  input: { fontSize: 15, minHeight: 38, maxHeight: 120, paddingHorizontal: 4 },
  composerBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  modeBtnText: { fontSize: 12, fontWeight: '600' },
  attachBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    maxWidth: 220,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: 180,
  },
  sendBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
  },
  menuText: { fontSize: 14, fontWeight: '600' },
});
