import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Volume2, Check } from 'lucide-react';
import type { VoiceOption } from '@shared/schema';

interface VoiceSelectorProps {
  currentVoice: string;
  onVoiceChange: (voice: string) => void;
  disabled?: boolean;
}

const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'alloy',
    name: 'Alloy',
    description: 'Balanced and versatile voice'
  },
  {
    id: 'ash',
    name: 'Ash',
    description: 'Smooth and mature tone'
  },
  {
    id: 'ballad',
    name: 'Ballad',
    description: 'Melodic and expressive'
  },
  {
    id: 'coral',
    name: 'Coral',
    description: 'Vibrant and cheerful'
  },
  {
    id: 'echo',
    name: 'Echo',
    description: 'Warm and friendly tone'
  },
  {
    id: 'sage',
    name: 'Sage',
    description: 'Wise and thoughtful'
  },
  {
    id: 'shimmer',
    name: 'Shimmer',
    description: 'Soft and soothing'
  },
  {
    id: 'verse',
    name: 'Verse',
    description: 'Rhythmic and poetic'
  }
];

export function VoiceSelector({ currentVoice, onVoiceChange, disabled = false }: VoiceSelectorProps) {
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<string | null>(null);

  const handleVoiceSelect = (voiceId: string) => {
    onVoiceChange(voiceId);
  };

  const selectedVoice = VOICE_OPTIONS.find(voice => voice.id === currentVoice) || VOICE_OPTIONS[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <Volume2 className="h-5 w-5" />
          <span>Voice Settings</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="voice-select" className="text-sm font-medium text-slate-700">
            Choose Voice Character
          </label>
          <Select 
            value={currentVoice} 
            onValueChange={handleVoiceSelect}
            disabled={disabled}
          >
            <SelectTrigger data-testid="voice-selector">
              <SelectValue placeholder="Select a voice">
                <div className="flex items-center space-x-2">
                  <span className="font-medium">{selectedVoice.name}</span>
                  <span className="text-sm text-slate-500">•</span>
                  <span className="text-sm text-slate-500">{selectedVoice.description}</span>
                </div>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {VOICE_OPTIONS.map((voice) => (
                <SelectItem key={voice.id} value={voice.id}>
                  <div className="flex items-center justify-between w-full">
                    <div className="flex flex-col">
                      <span className="font-medium">{voice.name}</span>
                      <span className="text-xs text-slate-500">{voice.description}</span>
                    </div>
                    {currentVoice === voice.id && (
                      <Check className="h-4 w-4 text-green-600 ml-2" />
                    )}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="text-xs text-slate-500 p-3 bg-slate-50 rounded-lg">
          <p className="font-medium mb-1">Voice Preview:</p>
          <p>Start a conversation to hear the selected voice in action. Voice changes take effect immediately for new responses.</p>
        </div>
      </CardContent>
    </Card>
  );
}