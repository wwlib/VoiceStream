import React, { useRef, useState, useCallback, useEffect } from 'react';

export function useAudio() {
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioBufferRef = useRef<Float32Array[]>([]);
  const processorRef = useRef<ScriptProcessorNode | null>(null);

  // Request microphone permission
  const requestPermission = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          sampleRate: 24000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        } 
      });
      
      streamRef.current = stream;
      setHasPermission(true);
      setError(null);
      
      return true;
    } catch (error) {
      console.error('Error requesting microphone permission:', error);
      setError('Microphone permission denied');
      setHasPermission(false);
      return false;
    }
  }, []);

  // Start recording
  const startRecording = useCallback(async (onAudioData?: (audioData: ArrayBuffer) => void) => {
    if (!streamRef.current) {
      const permitted = await requestPermission();
      if (!permitted) return false;
    }

    try {
      // Create audio context for processing
      audioContextRef.current = new AudioContext({ sampleRate: 24000 });
      const source = audioContextRef.current.createMediaStreamSource(streamRef.current!);
      
      // Create processor for real-time audio data
      processorRef.current = audioContextRef.current.createScriptProcessor(1024, 1, 1);
      
      // Store the callback in a ref to avoid stale closure issues
      const audioCallbackRef = { current: onAudioData };
      
      processorRef.current.onaudioprocess = (event) => {
        const inputBuffer = event.inputBuffer;
        const channelData = inputBuffer.getChannelData(0);
        
        // Calculate audio level for meter
        let sum = 0;
        for (let i = 0; i < channelData.length; i++) {
          sum += channelData[i] * channelData[i];
        }
        const rms = Math.sqrt(sum / channelData.length);
        const level = Math.min(1, rms * 10); // Amplify for visibility
        setAudioLevel(level);
        
        // Use callback directly from ref to avoid stale closure
        if (audioCallbackRef.current) {
          // Convert float32 to int16 - always send audio data while recording
          const int16Array = new Int16Array(channelData.length);
          for (let i = 0; i < channelData.length; i++) {
            int16Array[i] = Math.max(-32768, Math.min(32767, channelData[i] * 32768));
          }
          
          console.log('Sending audio data, level:', level.toFixed(3), 'bytes:', int16Array.buffer.byteLength);
          audioCallbackRef.current(int16Array.buffer);
        }
      };
      
      source.connect(processorRef.current);
      processorRef.current.connect(audioContextRef.current.destination);
      
      setIsRecording(true);
      setError(null);
      return true;
      
    } catch (error) {
      console.error('Error starting recording:', error);
      setError('Failed to start recording');
      return false;
    }
  }, [requestPermission]);

  // Stop recording
  const stopRecording = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    
    setIsRecording(false);
    setAudioLevel(0);
  }, []);

  // Play audio from array buffer
  const playAudio = useCallback(async (audioData: ArrayBuffer) => {
    try {
      setIsPlaying(true);
      
      const audioContext = new AudioContext({ sampleRate: 24000 });
      
      // Convert int16 to float32
      const int16Array = new Int16Array(audioData);
      const float32Array = new Float32Array(int16Array.length);
      for (let i = 0; i < int16Array.length; i++) {
        float32Array[i] = int16Array[i] / 32768;
      }
      
      const audioBuffer = audioContext.createBuffer(1, float32Array.length, 24000);
      audioBuffer.getChannelData(0).set(float32Array);
      
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      
      source.onended = () => {
        setIsPlaying(false);
        audioContext.close();
      };
      
      source.start();
      
    } catch (error) {
      console.error('Error playing audio:', error);
      setError('Failed to play audio');
      setIsPlaying(false);
    }
  }, []);

  // Cleanup
  useEffect(() => {
    return () => {
      stopRecording();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, [stopRecording]);

  return {
    isRecording,
    isPlaying,
    hasPermission,
    error,
    audioLevel,
    startRecording,
    stopRecording,
    playAudio,
    requestPermission,
  };
}
