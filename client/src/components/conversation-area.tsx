import { useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Trash2, Volume2, Mic, Bot } from 'lucide-react';
import type { ConversationMessage } from '@shared/schema';
import { formatTimestamp } from '@/lib/audio-utils';

interface ConversationAreaProps {
  messages: ConversationMessage[];
  isProcessing: boolean;
  onClearHistory: () => void;
  onPlayMessage?: (audioUrl: string) => void;
}

export function ConversationArea({ 
  messages, 
  isProcessing, 
  onClearHistory, 
  onPlayMessage 
}: ConversationAreaProps) {
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [messages, isProcessing]);

  return (
    <Card className="h-96 flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between p-4 border-b border-slate-200">
        <h2 className="font-medium text-slate-800" data-testid="conversation-title">
          Conversation
        </h2>
        <Button 
          variant="ghost" 
          size="sm"
          onClick={onClearHistory}
          className="text-slate-400 hover:text-slate-600"
          data-testid="button-clear-history"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </CardHeader>
      
      <CardContent className="flex-1 p-4 overflow-y-auto" ref={scrollAreaRef}>
        {messages.length === 0 && !isProcessing ? (
          <div className="flex-1 flex items-center justify-center text-slate-400" data-testid="empty-state">
            <div className="text-center">
              <Mic className="h-8 w-8 mx-auto mb-2" />
              <p className="text-sm">Start a conversation by pressing the microphone button</p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
                data-testid={`message-${message.type}-${message.id}`}
              >
                <div className="max-w-xs lg:max-w-md">
                  <div
                    className={`rounded-xl px-4 py-2 ${
                      message.type === 'user'
                        ? 'bg-blue-600 text-white rounded-br-sm'
                        : 'bg-slate-100 text-slate-800 rounded-bl-sm'
                    }`}
                  >
                    <p className="text-sm" data-testid={`text-message-${message.id}`}>
                      {message.content}
                    </p>
                  </div>
                  <div className={`flex items-center mt-1 space-x-1 ${
                    message.type === 'user' ? 'justify-end' : 'justify-start'
                  }`}>
                    {message.type === 'user' ? (
                      <Mic className="h-3 w-3 text-slate-400" />
                    ) : (
                      <Bot className="h-3 w-3 text-slate-400" />
                    )}
                    <span className="text-xs text-slate-500" data-testid={`timestamp-${message.id}`}>
                      {formatTimestamp(message.timestamp)}
                    </span>
                    {message.type === 'assistant' && message.audioUrl && onPlayMessage && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onPlayMessage(message.audioUrl!)}
                        className="h-auto p-0 ml-2 text-slate-400 hover:text-slate-600"
                        data-testid={`button-play-${message.id}`}
                      >
                        <Volume2 className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            
            {isProcessing && (
              <div className="flex justify-start" data-testid="processing-indicator">
                <div className="max-w-xs lg:max-w-md">
                  <div className="bg-slate-100 text-slate-800 rounded-xl rounded-bl-sm px-4 py-3">
                    <div className="flex items-center space-x-2">
                      <div className="flex space-x-1">
                        <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce"></div>
                        <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                        <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                      </div>
                      <span className="text-sm text-slate-500">AI is thinking...</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
