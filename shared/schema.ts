import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, json } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const conversations = pgTable("conversations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: text("session_id").notNull(),
  messages: json("messages").$type<ConversationMessage[]>().notNull().default([]),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertConversationSchema = createInsertSchema(conversations).pick({
  sessionId: true,
  messages: true,
});

export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type Conversation = typeof conversations.$inferSelect;

export interface ConversationMessage {
  id: string;
  type: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  audioUrl?: string;
}

export interface WebSocketMessage {
  type: 'session.update' | 'input_audio_buffer.append' | 'input_audio_buffer.commit' | 'response.create' | 'conversation.item.create' | 'error' | 'connection.status';
  data?: any;
}

export interface ConnectionStatus {
  status: 'connected' | 'connecting' | 'disconnected';
  sessionId?: string;
  error?: string;
}

export interface VoiceOption {
  id: string;
  name: string;
  description: string;
}
