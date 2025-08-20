import { type Conversation, type InsertConversation, type ConversationMessage } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  getConversation(sessionId: string): Promise<Conversation | undefined>;
  createConversation(conversation: InsertConversation): Promise<Conversation>;
  updateConversation(sessionId: string, messages: ConversationMessage[]): Promise<Conversation>;
  deleteConversation(sessionId: string): Promise<boolean>;
}

export class MemStorage implements IStorage {
  private conversations: Map<string, Conversation>;

  constructor() {
    this.conversations = new Map();
  }

  async getConversation(sessionId: string): Promise<Conversation | undefined> {
    return Array.from(this.conversations.values()).find(
      (conversation) => conversation.sessionId === sessionId,
    );
  }

  async createConversation(insertConversation: InsertConversation): Promise<Conversation> {
    const id = randomUUID();
    const now = new Date();
    const conversation: Conversation = {
      id,
      sessionId: insertConversation.sessionId,
      messages: insertConversation.messages as ConversationMessage[] || [],
      createdAt: now,
      updatedAt: now,
    };
    this.conversations.set(id, conversation);
    return conversation;
  }

  async updateConversation(sessionId: string, messages: ConversationMessage[]): Promise<Conversation> {
    const existing = await this.getConversation(sessionId);
    if (!existing) {
      throw new Error("Conversation not found");
    }
    
    const updated: Conversation = {
      ...existing,
      messages,
      updatedAt: new Date(),
    };
    
    this.conversations.set(existing.id, updated);
    return updated;
  }

  async deleteConversation(sessionId: string): Promise<boolean> {
    const existing = await this.getConversation(sessionId);
    if (!existing) {
      return false;
    }
    
    return this.conversations.delete(existing.id);
  }
}

export const storage = new MemStorage();
