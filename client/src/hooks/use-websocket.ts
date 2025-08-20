import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { WebSocketMessage, ConnectionStatus } from '@shared/schema';

export function useWebSocket() {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus['status']>('disconnected');
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const messageHandlersRef = useRef<Map<string, (data: any) => void>>(new Map());

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    setConnectionStatus('connecting');
    setError(null);

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected');
        setConnectionStatus('connected');
        setError(null);
      };

      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          
          if (message.type === 'connection.status') {
            const status = message.data as ConnectionStatus;
            setConnectionStatus(status.status);
            if (status.sessionId) {
              setSessionId(status.sessionId);
            }
            if (status.error) {
              setError(status.error);
            }
          } else if (message.type === 'error') {
            // Only set error if it's not a harmless one
            const errorMsg = message.data.message;
            if (!errorMsg.includes('input_audio_buffer_commit_empty') && 
                !errorMsg.includes('conversation_already_has_active_response') &&
                !errorMsg.includes('buffer too small')) {
              setError(errorMsg);
            } else {
              // Clear error for harmless errors
              setError(null);
            }
          } else {
            // Handle other message types
            const handler = messageHandlersRef.current.get(message.type);
            if (handler) {
              handler(message.data);
            }
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        setConnectionStatus('disconnected');
        
        // Attempt to reconnect after 3 seconds
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, 3000);
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        setError('Connection error');
        setConnectionStatus('disconnected');
      };

    } catch (error) {
      console.error('Failed to create WebSocket:', error);
      setError('Failed to create connection');
      setConnectionStatus('disconnected');
    }
  }, []);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    
    setConnectionStatus('disconnected');
    setSessionId(null);
  }, []);

  const sendMessage = useCallback((message: WebSocketMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
      return true;
    }
    return false;
  }, []);

  const onMessage = useCallback((type: string, handler: (data: any) => void) => {
    messageHandlersRef.current.set(type, handler);
    
    return () => {
      messageHandlersRef.current.delete(type);
    };
  }, []);

  useEffect(() => {
    connect();
    
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return {
    connectionStatus,
    error,
    sessionId,
    sendMessage,
    onMessage,
    connect,
    disconnect,
  };
}
