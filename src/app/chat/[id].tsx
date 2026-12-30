import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ChatScreen } from '@/components/ChatScreen';

export default function ChatDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatScreen key={id} initialChatId={id} />;
}
