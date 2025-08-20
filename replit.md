# Voice Chat Application

## Overview

This is a real-time voice chat application that allows users to have voice conversations with an AI assistant. The app features a modern React frontend with shadcn/ui components and a Node.js/Express backend with WebSocket support. Users can record their voice, send it to OpenAI's API, and receive both text and audio responses from the AI assistant.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript using Vite as the build tool
- **UI Library**: shadcn/ui components built on Radix UI primitives
- **Styling**: Tailwind CSS with CSS custom properties for theming
- **State Management**: React hooks for local state, TanStack Query for server state
- **Routing**: Wouter for lightweight client-side routing
- **Real-time Communication**: Native WebSocket API with custom hooks

### Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **WebSocket Server**: Native WebSocket implementation for real-time communication
- **Development Setup**: Vite middleware integration for seamless full-stack development
- **Session Management**: UUID-based session identification for conversation tracking
- **Error Handling**: Centralized error middleware with structured error responses

### Data Storage Solutions
- **Database**: PostgreSQL with Drizzle ORM for type-safe database operations
- **Schema**: Conversations table storing session ID, messages array, and timestamps
- **Fallback Storage**: In-memory storage implementation for development/testing
- **Database Provider**: Neon Database (serverless PostgreSQL)

### Authentication and Authorization
- **Current State**: No authentication system implemented
- **Session Management**: Anonymous sessions identified by UUID
- **Future Consideration**: Authentication system can be added without major architectural changes

### Real-time Communication
- **WebSocket Protocol**: Custom message types for different operations
- **Message Types**: Connection status, audio data transfer, conversation updates, error handling
- **Audio Processing**: Client-side audio recording with Web Audio API
- **Data Encoding**: Base64 encoding for audio data transmission

### Audio Processing
- **Recording**: Web Audio API with MediaRecorder for voice capture
- **Format**: 16kHz mono audio optimized for speech recognition
- **Streaming**: Real-time audio data transmission via WebSocket
- **Playback**: Audio element-based playback for AI responses

## External Dependencies

### Core Dependencies
- **OpenAI API**: GPT-4 integration for conversational AI with audio capabilities
- **Neon Database**: Serverless PostgreSQL database hosting
- **Drizzle ORM**: Type-safe database operations with PostgreSQL dialect

### Frontend Libraries
- **React Ecosystem**: React, React DOM, React Query for data fetching
- **UI Components**: Extensive Radix UI component collection via shadcn/ui
- **Styling**: Tailwind CSS with class-variance-authority for component variants
- **Utilities**: clsx for conditional classes, date-fns for date formatting

### Backend Dependencies
- **Express.js**: Web server framework with JSON parsing middleware
- **WebSocket**: Native WebSocket server for real-time communication
- **Development**: tsx for TypeScript execution, esbuild for production builds

### Development Tools
- **Build System**: Vite with React plugin and TypeScript support
- **Code Quality**: TypeScript for type safety, ESLint configuration ready
- **Development Experience**: Replit-specific plugins for enhanced development workflow