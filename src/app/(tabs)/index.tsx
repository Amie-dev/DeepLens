import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ChatScreen } from '@/components/ChatScreen';
import type { SearchModeId } from '@/db/queries';

export default function SearchTab() {
  const params = useLocalSearchParams<{ q?: string; mode?: SearchModeId }>();
  return <ChatScreen initialPrompt={params.q} initialMode={params.mode} />;
}
