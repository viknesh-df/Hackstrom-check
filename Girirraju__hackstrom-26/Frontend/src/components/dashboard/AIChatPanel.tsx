import React, { useState, useRef, useEffect } from "react";
import { Send, User, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import intelligenceApi from "@/api/intelligence";

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp?: string;
  toolCalls?: { tool: string; result?: string }[];
}

const QUICK_PROMPTS = [
  "What's the weather in the Strait of Malacca?",
  "Show me the latest maritime news",
  "Any tsunami alerts?",
  "Is it safe to transit the Strait of Hormuz?",
];

/**
 * Strip recurring LLM boilerplate that the backend tends to append.
 * Removes any sentence/paragraph that begins with known filler phrases.
 */
const BOILERPLATE_PATTERNS = [
  /Data Freshness[:\s][\s\S]*/i,
  /Please let me know if you have any (further )?questions[\s\S]*/i,
  /If you have any (further )?questions[\s\S]*/i,
  /Feel free to (ask|reach out)[\s\S]*/i,
  /Safety is my top priority[\s\S]*/i,
  /I('ll| will) continue to monitor[\s\S]*/i,
  /I('m| am) here to help you navigate[\s\S]*/i,
];

function sanitizeResponse(text: string): string {
  let result = text;
  for (const pattern of BOILERPLATE_PATTERNS) {
    result = result.replace(pattern, "");
  }
  return result.trimEnd();
}

const AIChatPanel = () => {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "👋 **Welcome to Gubernator AI!** I'm your maritime navigation assistant.\n\n" +
        "I can help with weather, news, earthquakes, route planning, and risk assessments.\n\n" +
        "Try asking me something!",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId] = useState(() => `session_${Date.now()}`);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = async (text?: string) => {
    const msgText = text || input.trim();
    if (!msgText || isLoading) return;

    const userMessage: Message = {
      role: "user",
      content: msgText,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await intelligenceApi.chat(msgText, sessionId);
      const data = response.data;

      const assistantMessage: Message = {
        role: "assistant",
        content: sanitizeResponse(data.response || "No response received."),
        timestamp: data.timestamp,
        toolCalls: data.tool_calls,
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error: unknown) {
      const errMsg = error instanceof Error ? error.message : "Could not reach the backend.";
      const errorMessage: Message = {
        role: "assistant",
        content: `❌ Connection error: ${errMsg}`,
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const clearChat = async () => {
    try {
      await intelligenceApi.clearChatSession(sessionId);
    } catch { /* Session clear is best-effort */ }
    setMessages([
      {
        role: "assistant",
        content: "💬 Chat cleared. How can I help you?",
      },
    ]);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  // Simple markdown-like formatting
  const formatContent = (text: string) => {
    return text.split("\n").map((line, i) => {
      // Bold
      let formatted = line.replace(/\*\*(.*?)\*\*/g, '<strong class="text-primary">$1</strong>');
      // Emoji headers
      formatted = formatted.replace(/^(#{1,3})\s+(.*)/, '<span class="text-primary font-heading text-sm">$2</span>');
      // List items
      if (formatted.startsWith("- ")) {
        formatted = `<span class="text-muted-foreground">•</span> ${formatted.slice(2)}`;
      }

      return (
        <span
          key={i}
          className="block leading-relaxed"
          dangerouslySetInnerHTML={{ __html: formatted }}
        />
      );
    });
  };

  return (
    <div className="flex flex-col h-full bg-card border-l border-border">
      {/* Header */}
      <div className="p-4 border-b border-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center overflow-hidden">
            <img src="/Gubernator Transparent.png" alt="Gubernator AI" className="w-6 h-6 object-contain" />
          </div>
          <div>
            <h3 className="font-heading text-sm text-primary">Gubernator AI</h3>
            <p className="text-[10px] text-muted-foreground">Maritime Assistant</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={clearChat}
          title="Clear chat"
          className="text-muted-foreground hover:text-primary"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}
          >
            <div
              className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${
                msg.role === "user"
                  ? "bg-primary/30"
                  : "bg-muted"
              }`}
            >
              {msg.role === "user" ? (
                <User className="h-3.5 w-3.5 text-primary" />
              ) : (
                <img src="/Gubernator Transparent.png" alt="Gubernator AI" className="w-4 h-4 object-contain" />
              )}
            </div>
            <div
              className={`max-w-[85%] rounded-lg px-3 py-2 text-xs ${
                msg.role === "user"
                  ? "bg-primary/15 text-foreground"
                  : "bg-muted/50 text-foreground"
              }`}
            >
              {formatContent(msg.content)}
              {msg.toolCalls && msg.toolCalls.length > 0 && (
                <div className="mt-2 pt-2 border-t border-border/50">
                  <span className="text-[10px] text-muted-foreground">
                    🔧 Used: {msg.toolCalls.map((t) => t.tool).join(", ")}
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex gap-3">
            <div className="shrink-0 w-7 h-7 rounded-full bg-muted border border-primary/20 flex items-center justify-center overflow-hidden">
              <img src="/Gubernator Transparent.png" alt="Gubernator AI" className="w-4 h-4 object-contain animate-pulse" />
            </div>
            <div className="bg-muted/50 rounded-lg px-3 py-2">
              <Loader2 className="h-4 w-4 text-primary animate-spin" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompts */}
      {messages.length <= 1 && (
        <div className="px-4 pb-2 flex flex-wrap gap-1.5 shrink-0">
          {QUICK_PROMPTS.map((prompt, idx) => (
            <button
              key={idx}
              onClick={() => sendMessage(prompt)}
              className="text-[10px] px-2 py-1 rounded-full border border-primary/20 text-muted-foreground 
                         hover:border-primary/50 hover:text-primary transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="p-3 border-t border-border shrink-0">
        <div className="flex gap-2">
          <Input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about weather, news, routes..."
            className="bg-muted/30 text-xs h-9"
            disabled={isLoading}
          />
          <Button
            size="icon"
            variant="maritime"
            className="h-9 w-9 shrink-0"
            onClick={() => sendMessage()}
            disabled={isLoading || !input.trim()}
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default AIChatPanel;
