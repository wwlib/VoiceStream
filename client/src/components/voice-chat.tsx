import { useState, useEffect, useCallback } from 'react';
import { ConversationArea } from './conversation-area';
import { VoiceControls } from './voice-controls';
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
  const [recordingStartTime, setRecordingStartTime] = useState<number | null>(null);
  const [hasAudioData, setHasAudioData] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  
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

  // Debug error states and clear persistent errors
  useEffect(() => {
    console.log('Current error states:', { wsError, audioError, connectionStatus });
  }, [wsError, audioError, connectionStatus]);

  // Handle incoming messages from WebSocket
  useEffect(() => {
    const unsubscribers = [
      onMessage('conversation.item.create', (message: ConversationMessage) => {
        setMessages(prev => [...prev, message]);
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
        // Play accumulated audio
        if (audioBuffer.length > 0) {
          const totalLength = audioBuffer.reduce((sum, buffer) => sum + buffer.byteLength, 0);
          const combinedBuffer = new ArrayBuffer(totalLength);
          const combinedView = new Uint8Array(combinedBuffer);
          
          let offset = 0;
          audioBuffer.forEach(buffer => {
            combinedView.set(new Uint8Array(buffer), offset);
            offset += buffer.byteLength;
          });
          
          playAudio(combinedBuffer);
          setAudioBuffer([]);
        }
      }),

      onMessage('input_audio_buffer.speech_started', () => {
        setIsProcessing(true);
      }),

      onMessage('input_audio_buffer.speech_stopped', () => {
        // Speech ended, request response
        sendMessage({ type: 'response.create' });
      }),

      onMessage('error', (data: { message: string }) => {
        // Only show error if it's not about expected/harmless errors
        if (!data.message.includes('conversation_already_has_active_response') && 
            !data.message.includes('input_audio_buffer_commit_empty')) {
          toast({
            title: "Error",
            description: data.message,
            variant: "destructive",
          });
        }
        setIsProcessing(false);
      }),
    ];

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  }, [onMessage, sendMessage, playAudio, audioBuffer, toast]);

  // Handle recording toggle
  const handleToggleRecording = useCallback(async () => {
    console.log('Toggle recording clicked. Current state:', { isRecording, hasAudioData, recordingStartTime, isCommitting });
    
    // Prevent multiple clicks while committing
    if (isCommitting) {
      console.log('Already committing, ignoring click');
      return;
    }
    
    if (isRecording) {
      console.log('Stopping recording...');
      stopRecording();
      
      // Check if we have sufficient recording time and audio data
      const recordingDuration = recordingStartTime ? Date.now() - recordingStartTime : 0;
      const minRecordingTime = 200; // Minimum 200ms of recording
      
      console.log('Recording duration:', recordingDuration, 'ms, hasAudioData:', hasAudioData);
      
      if (recordingDuration < minRecordingTime || !hasAudioData) {
        toast({
          title: "Recording Too Short",
          description: "Please record for at least 200ms and speak into the microphone.",
          variant: "destructive",
        });
        setRecordingStartTime(null);
        setHasAudioData(false);
        return;
      }
      
      // Commit the audio buffer (only once)
      setIsCommitting(true);
      console.log('Committing audio buffer');
      sendMessage({ type: 'input_audio_buffer.commit' });
      
      // Reset state after a delay to prevent multiple commits
      setTimeout(() => {
        setIsCommitting(false);
        setRecordingStartTime(null);
        setHasAudioData(false);
      }, 1000);
      
    } else if (!isCommitting) {
      console.log('Starting recording...');
      setRecordingStartTime(Date.now());
      setHasAudioData(false);
      
      const success = await startRecording((audioData) => {
        // Send audio data to server
        const base64Audio = arrayBufferToBase64(audioData);
        console.log(`Audio callback triggered! Sending audio to server (${base64Audio.length} chars base64)`);
        sendMessage({
          type: 'input_audio_buffer.append',
          data: { audio: base64Audio },
        });
        setHasAudioData(true);
      });
      
      console.log('Recording start result:', success);
      
      if (!success) {
        toast({
          title: "Recording Failed",
          description: "Could not access microphone. Please check permissions.",
          variant: "destructive",
        });
        setRecordingStartTime(null);
      }
    }
  }, [isRecording, startRecording, stopRecording, sendMessage, toast, recordingStartTime, hasAudioData, isCommitting]);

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
        
        <div className="mt-6">
          <VoiceControls
            isRecording={isRecording}
            isProcessing={isProcessing || isPlaying}
            hasPermission={hasPermission}
            audioLevel={audioLevel}
            onToggleRecording={handleToggleRecording}
            onRequestPermission={handleRequestPermission}
          />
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
                  <p className="text-xs mt-1">Debug: wsError="{wsError}", audioError="{audioError}"</p>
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
