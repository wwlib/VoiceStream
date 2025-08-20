import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import OpenAI from "openai";
import { storage } from "./storage";
import { randomUUID } from "crypto";
import type { WebSocketMessage, ConversationMessage, ConnectionStatus } from "@shared/schema";

// the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY_ENV_VAR || "default_key",
});

interface ClientConnection {
  ws: WebSocket;
  sessionId: string;
  openaiWs?: WebSocket;
}

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);

  // Create WebSocket server on distinct path to avoid conflicts with Vite HMR
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  const clients = new Map<string, ClientConnection>();

  wss.on('connection', async (ws) => {
    const sessionId = randomUUID();
    console.log(`Client connected: ${sessionId}`);

    const client: ClientConnection = {
      ws,
      sessionId,
    };
    clients.set(sessionId, client);

    // Create conversation record
    try {
      await storage.createConversation({
        sessionId,
        messages: [],
      });
    } catch (error) {
      console.error('Failed to create conversation:', error);
    }

    // Send connection status
    const statusMessage: WebSocketMessage = {
      type: 'connection.status',
      data: { status: 'connected', sessionId } as ConnectionStatus,
    };
    ws.send(JSON.stringify(statusMessage));

    // Connect to OpenAI Realtime API
    try {
      const openaiWs = new WebSocket('wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-10-01', {
        headers: {
          'Authorization': `Bearer ${openai.apiKey}`,
          'OpenAI-Beta': 'realtime=v1',
        },
      });

      client.openaiWs = openaiWs;

      openaiWs.on('open', () => {
        console.log('Connected to OpenAI Realtime API');
        
        // Configure the session (with default voice)
        openaiWs.send(JSON.stringify({
          type: 'session.update',
          session: {
            modalities: ['text', 'audio'],
            instructions: 'You are a helpful assistant. Respond conversationally and naturally.',
            voice: 'alloy',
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
          },
        }));
      });

      openaiWs.on('message', async (data) => {
        try {
          const message = JSON.parse(data.toString());
          console.log('OpenAI message:', message.type);

          // Handle different message types from OpenAI
          switch (message.type) {
            case 'conversation.item.created':
              if (message.item.type === 'message') {
                const itemContent = message.item.content?.[0]?.transcript || message.item.content?.[0]?.text || '';
                
                // Only create message if it has meaningful content
                if (itemContent && itemContent.trim().length > 0) {
                  const conversationMessage: ConversationMessage = {
                    id: message.item.id,
                    type: message.item.role === 'user' ? 'user' : 'assistant',
                    content: itemContent.trim(),
                    timestamp: new Date().toISOString(),
                  };

                  // Update conversation in storage
                  const conversation = await storage.getConversation(sessionId);
                  if (conversation) {
                    const updatedMessages = [...conversation.messages, conversationMessage];
                    await storage.updateConversation(sessionId, updatedMessages);
                  }

                  // Forward to client
                  ws.send(JSON.stringify({
                    type: 'conversation.item.create',
                    data: conversationMessage,
                  }));
                } else {
                  console.log('Skipping empty conversation item:', itemContent);
                }
              }
              break;

            case 'conversation.item.input_audio_transcription.completed':
              // User's speech transcription completed
              console.log('User transcript completed:', JSON.stringify(message, null, 2));
              const userTranscript = message.transcript || message.text || '';
              
              // Only create message if transcript has meaningful content
              if (userTranscript && userTranscript.trim().length > 0) {
                const userMessage: ConversationMessage = {
                  id: message.item_id || 'user_' + Date.now(),
                  type: 'user',
                  content: userTranscript.trim(),
                  timestamp: new Date().toISOString(),
                };

                // Update conversation in storage
                const userConversation = await storage.getConversation(sessionId);
                if (userConversation) {
                  const updatedMessages = [...userConversation.messages, userMessage];
                  await storage.updateConversation(sessionId, updatedMessages);
                }

                // Forward to client
                ws.send(JSON.stringify({
                  type: 'conversation.item.create',
                  data: userMessage,
                }));
              } else {
                console.log('Skipping empty user transcript:', userTranscript);
              }
              break;

            case 'response.audio_transcript.done':
              // Assistant's speech transcription completed
              console.log('Assistant transcript completed:', JSON.stringify(message, null, 2));
              const assistantTranscript = message.transcript || message.text || '';
              
              // Only create message if transcript has meaningful content
              if (assistantTranscript && assistantTranscript.trim().length > 0) {
                const assistantMessage: ConversationMessage = {
                  id: message.item_id || 'assistant_' + Date.now(),
                  type: 'assistant',
                  content: assistantTranscript.trim(),
                  timestamp: new Date().toISOString(),
                };

                // Update conversation in storage
                const assistantConversation = await storage.getConversation(sessionId);
                if (assistantConversation) {
                  const updatedMessages = [...assistantConversation.messages, assistantMessage];
                  await storage.updateConversation(sessionId, updatedMessages);
                }

                // Forward to client
                ws.send(JSON.stringify({
                  type: 'conversation.item.create',
                  data: assistantMessage,
                }));
              } else {
                console.log('Skipping empty assistant transcript:', assistantTranscript);
              }
              break;

            case 'response.audio.delta':
              // Forward audio data to client
              if (message.delta) {
                ws.send(JSON.stringify({
                  type: 'response.audio.delta',
                  data: { delta: message.delta },
                }));
              }
              break;

            case 'response.audio.done':
              ws.send(JSON.stringify({
                type: 'response.audio.done',
                data: {},
              }));
              break;

            case 'input_audio_buffer.speech_started':
              ws.send(JSON.stringify({
                type: 'input_audio_buffer.speech_started',
                data: {},
              }));
              break;

            case 'input_audio_buffer.speech_stopped':
              ws.send(JSON.stringify({
                type: 'input_audio_buffer.speech_stopped',
                data: {},
              }));
              break;

            case 'error':
              console.error('OpenAI error:', message);
              // Only forward serious errors, not harmless ones
              const errorMsg = message.error?.message || 'Unknown error';
              if (!errorMsg.includes('input_audio_buffer_commit_empty') && 
                  !errorMsg.includes('conversation_already_has_active_response')) {
                ws.send(JSON.stringify({
                  type: 'error',
                  data: { message: errorMsg },
                }));
              }
              break;
          }
        } catch (error) {
          console.error('Error processing OpenAI message:', error);
        }
      });

      openaiWs.on('error', (error) => {
        console.error('OpenAI WebSocket error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          data: { message: 'OpenAI connection error' },
        }));
      });

      openaiWs.on('close', () => {
        console.log('OpenAI WebSocket closed');
        ws.send(JSON.stringify({
          type: 'connection.status',
          data: { status: 'disconnected' } as ConnectionStatus,
        }));
      });

    } catch (error) {
      console.error('Failed to connect to OpenAI:', error);
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: 'Failed to connect to OpenAI API' },
      }));
    }

    // Handle client messages
    ws.on('message', async (data) => {
      try {
        const message: WebSocketMessage = JSON.parse(data.toString());
        
        switch (message.type) {
          case 'input_audio_buffer.append':
            // Forward audio to OpenAI
            if (client.openaiWs && client.openaiWs.readyState === WebSocket.OPEN) {
              console.log(`Forwarding audio to OpenAI (${message.data.audio.length} bytes)`);
              client.openaiWs.send(JSON.stringify({
                type: 'input_audio_buffer.append',
                audio: message.data.audio,
              }));
            } else {
              console.log('OpenAI WebSocket not ready, dropping audio data');
            }
            break;

          case 'input_audio_buffer.commit':
            // Commit audio buffer
            if (client.openaiWs && client.openaiWs.readyState === WebSocket.OPEN) {
              console.log('Committing audio buffer to OpenAI');
              client.openaiWs.send(JSON.stringify({
                type: 'input_audio_buffer.commit',
              }));
            } else {
              console.log('OpenAI WebSocket not ready, cannot commit audio buffer');
            }
            break;

          case 'session.update':
            // Update session configuration (e.g., voice change)
            if (client.openaiWs && client.openaiWs.readyState === WebSocket.OPEN) {
              console.log('Updating session configuration:', message.data);
              client.openaiWs.send(JSON.stringify({
                type: 'session.update',
                session: message.data.session
              }));
            }
            break;

          case 'response.create':
            // Request response from OpenAI
            if (client.openaiWs && client.openaiWs.readyState === WebSocket.OPEN) {
              client.openaiWs.send(JSON.stringify({
                type: 'response.create',
                response: {
                  modalities: ['text', 'audio'],
                },
              }));
            }
            break;
        }
      } catch (error) {
        console.error('Error processing client message:', error);
        ws.send(JSON.stringify({
          type: 'error',
          data: { message: 'Invalid message format' },
        }));
      }
    });

    ws.on('close', () => {
      console.log(`Client disconnected: ${sessionId}`);
      if (client.openaiWs) {
        client.openaiWs.close();
      }
      clients.delete(sessionId);
    });

    ws.on('error', (error) => {
      console.error('Client WebSocket error:', error);
    });
  });

  // REST API endpoints
  app.get('/api/conversations/:sessionId', async (req, res) => {
    try {
      const conversation = await storage.getConversation(req.params.sessionId);
      if (!conversation) {
        return res.status(404).json({ message: 'Conversation not found' });
      }
      res.json(conversation);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch conversation' });
    }
  });

  app.delete('/api/conversations/:sessionId', async (req, res) => {
    try {
      const deleted = await storage.deleteConversation(req.params.sessionId);
      if (!deleted) {
        return res.status(404).json({ message: 'Conversation not found' });
      }
      res.json({ message: 'Conversation deleted' });
    } catch (error) {
      res.status(500).json({ message: 'Failed to delete conversation' });
    }
  });

  return httpServer;
}
