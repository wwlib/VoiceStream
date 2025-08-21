import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Mic, MicOff, Volume2, Settings, Square } from 'lucide-react';

interface VoiceControlsProps {
  isRecording: boolean;
  isProcessing: boolean;
  hasPermission: boolean | null;
  audioLevel: number;
  onToggleRecording: () => void;
  onRequestPermission: () => void;
}

export function VoiceControls({
  isRecording,
  isProcessing,
  hasPermission,
  audioLevel,
  onToggleRecording,
  onRequestPermission,
}: VoiceControlsProps) {
  const getStatusText = () => {
    if (!hasPermission) return 'Enable microphone access';
    if (isProcessing) return 'Processing...';
    if (isRecording) return 'Listening... Click to stop';
    return 'Click to start listening';
  };

  const getStatusDetail = () => {
    if (!hasPermission) return 'Microphone access is required for voice chat';
    if (isProcessing) return 'AI is generating a response';
    if (isRecording) return 'Start speaking - I\'ll respond automatically when you finish';
    return 'Voice Assistant with automatic response detection';
  };

  const getButtonIcon = () => {
    if (isProcessing) return <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>;
    if (isRecording) return <Square className="h-6 w-6" />;
    return <Mic className="h-6 w-6 group-hover:scale-110 transition-transform" />;
  };

  const getButtonClass = () => {
    if (hasPermission === false) return 'bg-red-500 hover:bg-red-600';
    if (isProcessing) return 'bg-amber-500 cursor-not-allowed';
    if (isRecording) return 'bg-red-500 hover:bg-red-600 animate-pulse';
    return 'bg-green-600 hover:bg-green-700';
  };

  const handleButtonClick = () => {
    if (hasPermission === false) {
      onRequestPermission();
    } else {
      // Always allow toggle - even during processing for manual stop
      onToggleRecording();
    }
  };

  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex flex-col items-center space-y-4">
          {/* Recording Button */}
          <div className="relative">
            {/* Pulse rings for recording state */}
            {isRecording && (
              <>
                <div className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-75"></div>
                <div className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-50" style={{ animationDelay: '0.5s' }}></div>
              </>
            )}
            
            <Button
              onClick={handleButtonClick}
              disabled={false}
              className={`relative w-20 h-20 rounded-full shadow-lg transition-all duration-200 text-white group ${getButtonClass()}`}
              data-testid="button-record"
            >
              {getButtonIcon()}
            </Button>
          </div>
          
          {/* Audio Level Meter */}
          {hasPermission && (
            <div className="w-full max-w-xs">
              <div className="text-center mb-2">
                <span className="text-xs text-slate-500">Audio Level: {(audioLevel * 100).toFixed(0)}%</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2">
                <div 
                  className={`h-2 rounded-full transition-all duration-75 ${
                    audioLevel > 0.3 ? 'bg-green-500' : 
                    audioLevel > 0.1 ? 'bg-yellow-500' : 
                    'bg-slate-300'
                  }`}
                  style={{ width: `${Math.max(2, audioLevel * 100)}%` }}
                ></div>
              </div>
            </div>
          )}
          
          {/* Status Text */}
          <div className="text-center">
            <p className="text-lg font-medium text-slate-800" data-testid="text-recording-status">
              {getStatusText()}
            </p>
            <p className="text-sm text-slate-500 mt-1" data-testid="text-status-detail">
              {getStatusDetail()}
            </p>
          </div>
          
          {/* Audio Controls */}
          <div className="flex items-center space-x-4 mt-4">
            <Button 
              variant="ghost" 
              size="sm"
              className="flex items-center space-x-2 px-4 py-2 text-slate-600 hover:text-slate-800 hover:bg-slate-50 rounded-lg transition-colors"
              data-testid="button-volume"
            >
              <Volume2 className="h-4 w-4" />
              <span className="text-sm font-medium">Volume</span>
            </Button>
            
            <div className="w-px h-6 bg-slate-200"></div>
            
            <Button 
              variant="ghost" 
              size="sm"
              className="flex items-center space-x-2 px-4 py-2 text-slate-600 hover:text-slate-800 hover:bg-slate-50 rounded-lg transition-colors"
              data-testid="button-settings"
            >
              <Settings className="h-4 w-4" />
              <span className="text-sm font-medium">Settings</span>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
