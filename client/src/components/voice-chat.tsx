import React, { useState, useEffect, useCallback } from 'react';
import { ConversationArea } from './conversation-area';
import { VoiceControls } from './voice-controls';
import { VoiceSelector } from './voice-selector';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AlertCircle, Wifi, WifiOff, Clock, Mic } from 'lucide-react';
import { useWebSocket } from '@/hooks/use-websocket';
import { useAudio } from '@/hooks/use-audio';
import { useToast } from '@/hooks/use-toast';
import type { ConversationMessage } from '@shared/schema';
import { arrayBufferToBase64, base64ToArrayBuffer } from '@/lib/audio-utils';

export function VoiceChat() {
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [audioBuffer, setAudioBuffer] = useState<ArrayBuffer[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [hasAudioData, setHasAudioData] = useState(false);
  const [currentVoice, setCurrentVoice] = useState('alloy');
  const [isResponsePending, setIsResponsePending] = useState(false);
  
  const { toast } = useToast();
  const { connectionStatus, error: wsError, sendMessage, onMessage } = useWebSocket();
  const { 
    isRecording, 
    isPlaying, 
    hasPermission, 
    error: audioError, 
    audioLevel,
    startRecording, 
    stopRecording, 
    playAudio, 
    requestPermission 
  } = useAudio();


  // Handle incoming messages from WebSocket
  useEffect(() => {
    const unsubscribers = [
      onMessage('conversation.item.create', (message: ConversationMessage) => {
        // Only add messages with actual content
        if (message.content && message.content.trim().length > 0) {
          setMessages(prev => [...prev, message]);
        } else {
          console.log('Skipping empty message:', message);
        }
        setIsProcessing(false);
      }),

      onMessage('response.audio.delta', (data: { delta: string }) => {
        try {
          // Validate base64 before decoding
          if (data.delta && typeof data.delta === 'string' && data.delta.length > 0) {
            const audioData = base64ToArrayBuffer(data.delta);
            setAudioBuffer(prev => [...prev, audioData]);
          }
        } catch (error) {
          console.warn('Failed to decode audio delta:', error, 'data:', data);
        }
      }),

      onMessage('response.audio.done', () => {
        // Add small delay to ensure all audio chunks are processed
        setTimeout(() => {
          // Play accumulated audio and reset response state
          if (audioBuffer.length > 0) {
            const totalLength = audioBuffer.reduce((sum, buffer) => sum + buffer.byteLength, 0);
            const combinedBuffer = new ArrayBuffer(totalLength);
            const combinedView = new Uint8Array(combinedBuffer);
            
            let offset = 0;
            audioBuffer.forEach(buffer => {
              combinedView.set(new Uint8Array(buffer), offset);
              offset += buffer.byteLength;
            });
            
            console.log(`Playing complete audio response: ${totalLength} bytes from ${audioBuffer.length} chunks`);
            playAudio(combinedBuffer);
            setAudioBuffer([]);
          }
          setIsResponsePending(false);
          setIsProcessing(false);
        }, 100); // 100ms delay to ensure all chunks are received
      }),

      onMessage('input_audio_buffer.speech_started', () => {
        setIsProcessing(true);
        console.log('Speech detected - processing...');
      }),

      onMessage('input_audio_buffer.speech_stopped', () => {
        console.log('Speech stopped - requesting AI response...');
        // Only request response if none is already pending
        if (!isResponsePending) {
          setIsResponsePending(true);
          sendMessage({ type: 'response.create' });
        } else {
          console.log('Response already pending, skipping request');
        }
      }),

      onMessage('error', (data: { message: string }) => {
        // Handle response collision errors silently
        if (data.message.includes('conversation_already_has_active_response')) {
          console.log('Response collision detected - this is normal with VAD');
          setIsResponsePending(false);
          return;
        }
        
        // Only show error if it's not about other expected/harmless errors
        if (!data.message.includes('input_audio_buffer_commit_empty')) {
          toast({
            title: "Error", 
            description: data.message,
            variant: "destructive",
          });
        }
        setIsProcessing(false);
        setIsResponsePending(false);
      }),
    ];

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  }, [onMessage, sendMessage, playAudio, audioBuffer, toast, isResponsePending]);

  // Handle listening toggle (continuous listening with VAD)
  const handleToggleListening = useCallback(async () => {
    console.log('Toggle listening clicked. Current state:', { isListening, isRecording });
    
    if (isListening) {
      console.log('Stopping continuous listening...');
      
      // Send commit signal to server to finalize any pending audio
      if (hasAudioData) {
        sendMessage({
          type: 'input_audio_buffer.commit'
        });
      }
      
      stopRecording();
      setIsListening(false);
      setHasAudioData(false);
      setIsProcessing(false);
    } else {
      console.log('Starting continuous listening...');
      
      const success = await startRecording((audioData) => {
        // Continuously send audio data to server for VAD processing
        const base64Audio = arrayBufferToBase64(audioData);
        sendMessage({
          type: 'input_audio_buffer.append',
          data: { audio: base64Audio },
        });
        setHasAudioData(true);
      });
      
      if (success) {
        setIsListening(true);
        toast({
          title: "Voice Assistant Active",
          description: "Start speaking - I'll respond automatically when you finish.",
        });
      } else {
        toast({
          title: "Microphone Access Failed",
          description: "Could not access microphone. Please check permissions.",
          variant: "destructive",
        });
      }
    }
  }, [isListening, isRecording, startRecording, stopRecording, sendMessage, toast]);

  // Handle voice change
  const handleVoiceChange = useCallback((voice: string) => {
    console.log('Changing voice to:', voice);
    setCurrentVoice(voice);
    
    // Send voice update to server
    sendMessage({
      type: 'session.update',
      data: {
        session: {
          modalities: ['text', 'audio'],
          instructions: 'You are a helpful assistant. Respond conversationally and naturally.',
          voice: voice,
          input_audio_format: 'pcm16',
          output_audio_format: 'pcm16',
          input_audio_transcription: {
            model: 'whisper-1',
          },
          turn_detection: {
            type: 'server_vad',
            threshold: 0.5,
            prefix_padding_ms: 300,
            silence_duration_ms: 500,
          },
        }
      }
    });

    toast({
      title: "Voice Updated",
      description: `Voice changed to ${voice}. The new voice will be used for the next response.`,
    });
  }, [sendMessage, toast]);

  // Handle permission request
  const handleRequestPermission = useCallback(async () => {
    const granted = await requestPermission();
    if (granted) {
      toast({
        title: "Microphone Access Granted",
        description: "You can now start voice recording.",
      });
    } else {
      toast({
        title: "Microphone Access Denied",
        description: "Please enable microphone access in your browser settings.",
        variant: "destructive",
      });
    }
  }, [requestPermission, toast]);

  // Clear conversation history
  const handleClearHistory = useCallback(() => {
    setMessages([]);
    toast({
      title: "Conversation Cleared",
      description: "Chat history has been cleared.",
    });
  }, [toast]);

  // Get connection status display
  const getConnectionStatus = () => {
    switch (connectionStatus) {
      case 'connected':
        return {
          icon: <Wifi className="h-2 w-2" />,
          text: 'Connected',
          className: 'bg-emerald-100 text-emerald-700',
          dotClassName: 'bg-emerald-500 animate-pulse',
        };
      case 'connecting':
        return {
          icon: <Clock className="h-2 w-2" />,
          text: 'Connecting...',
          className: 'bg-amber-100 text-amber-700',
          dotClassName: 'bg-amber-500 animate-pulse',
        };
      case 'disconnected':
        return {
          icon: <WifiOff className="h-2 w-2" />,
          text: 'Disconnected',
          className: 'bg-red-100 text-red-700',
          dotClassName: 'bg-red-500',
        };
    }
  };

  const status = getConnectionStatus();

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                <Mic className="h-4 w-4 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-slate-800" data-testid="app-title">
                  OpenAI Voice Chat
                </h1>
                <p className="text-sm text-slate-500">Real-time voice conversation</p>
              </div>
            </div>
            
            <div className={`flex items-center space-x-2 px-3 py-1.5 rounded-full ${status.className}`} data-testid="connection-status">
              <div className={`w-2 h-2 rounded-full ${status.dotClassName}`}></div>
              <span className="text-sm font-medium">{status.text}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-6">
        <ConversationArea
          messages={messages}
          isProcessing={isProcessing}
          onClearHistory={handleClearHistory}
        />
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
          <div>
            <VoiceControls
              isRecording={isListening}
              isProcessing={isProcessing || isPlaying}
              hasPermission={hasPermission}
              audioLevel={audioLevel}
              onToggleRecording={handleToggleListening}
              onRequestPermission={handleRequestPermission}
            />
          </div>
          
          <div>
            <VoiceSelector
              currentVoice={currentVoice}
              onVoiceChange={handleVoiceChange}
              disabled={isProcessing || isListening}
            />
          </div>
        </div>

        {/* Error Display */}
        {(wsError || audioError) && 
         !wsError?.includes('input_audio_buffer_commit_empty') && 
         !audioError?.includes('input_audio_buffer_commit_empty') && 
         !wsError?.includes('buffer too small') &&
         !audioError?.includes('buffer too small') && (
          <Alert className="mt-4 border-red-200 bg-red-50" data-testid="error-alert">
            <AlertCircle className="h-4 w-4 text-red-500" />
            <AlertDescription className="text-red-700">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-medium">Connection Error</h3>
                  <p className="mt-1">{wsError || audioError}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => window.location.reload()}
                  className="text-red-800 hover:text-red-900"
                  data-testid="button-retry"
                >
                  Retry
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 mt-auto">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex flex-col sm:flex-row justify-between items-center space-y-2 sm:space-y-0">
            <div className="flex items-center space-x-4 text-sm text-slate-500">
              <span>OpenAI Real-time API Demo</span>
              <span className="hidden sm:block">•</span>
              <span data-testid="api-status">API Status: {connectionStatus === 'connected' ? 'Active' : 'Inactive'}</span>
            </div>
            <div className="flex items-center space-x-4 text-sm">
              <a href="https://github.com" className="text-slate-500 hover:text-slate-700 transition-colors">
                <span className="mr-1">⭐</span>
                Source Code
              </a>
              <a href="https://platform.openai.com/docs" className="text-slate-500 hover:text-slate-700 transition-colors">
                <span className="mr-1">📖</span>
                API Docs
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
