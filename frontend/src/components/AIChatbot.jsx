import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Send, Bot, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AIChatbot = () => {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: "Hello! I am the Odisha Disease Surveillance AI Assistant. How can I help you today? You can ask me about outbreak prevention, hospital availability, or active case statistics.",
      timestamp: new Date()
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messageEndRef = useRef(null);

  const suggestedPrompts = [
    "Dengue prevention guidelines",
    "Active cases in Cuttack",
    "Show hospitals near me",
    "Waterborne outbreak measures"
  ];

  const handleSendMessage = async (text) => {
    if (!text.trim()) return;

    // Add user message
    const userMsg = { sender: 'user', text, timestamp: new Date() };
    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setIsTyping(true);

    try {
      const response = await fetch('http://localhost:3001/api/v1/chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          district: user?.district || null
        })
      });

      if (!response.ok) throw new Error('Chatbot error');
      const data = await response.json();
      
      const botMsg = {
        sender: 'bot',
        text: data.reply,
        timestamp: new Date()
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      // Offline fallback mock responses
      let replyText = "I'm having trouble reaching the AI server. Please make sure the backend is running. For immediate assistance, contact the toll-free health helpline at 104.";
      const q = text.toLowerCase();
      if (q.includes('dengue')) {
        replyText = "Dengue alert (Mock Fallback): Clean up standing water, sleep under insecticide-treated bed nets, and report any fever of 3+ days to your local ASHA worker.";
      } else if (q.includes('cuttack') || q.includes('khordha') || q.includes('puri')) {
        replyText = "Local records (Mock Fallback): There are active surveillance reports in this area. ASHA workers are conducting daily temperature checks.";
      }
      
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: replyText, timestamp: new Date() }
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  useEffect(() => {
    if (messageEndRef.current) {
      messageEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isTyping]);

  return (
    <>
      {/* Floating Toggle Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-govsaffron shadow-xl shadow-govsaffron/30 flex items-center justify-center text-white hover:scale-110 transition-all duration-200"
        title="AI Surveillance Assistant"
      >
        {isOpen ? <X size={20} /> : <MessageSquare size={20} />}
      </button>

      {/* Chat Window */}
      {isOpen && (
        <div className="fixed bottom-24 right-6 z-50 w-80 bg-slate-950 border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden" style={{ height: '420px' }}>
          {/* Header */}
          <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center gap-2">
            <Bot size={16} className="text-govsaffron" />
            <div>
              <p className="text-xs font-bold text-white">AI Surveillance Assistant</p>
              <p className="text-[10px] text-slate-400">Odisha Disease Intelligence</p>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {messages.map((msg, idx) => (
              <div key={idx} className={`flex gap-2 ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${msg.sender === 'bot' ? 'bg-govsaffron/20 text-govsaffron' : 'bg-slate-800 text-slate-400'}`}>
                  {msg.sender === 'bot' ? <Bot size={12} /> : <User size={12} />}
                </div>
                <div className={`max-w-[80%] px-3 py-2 rounded-xl text-xs leading-relaxed ${
                  msg.sender === 'bot' 
                    ? 'bg-slate-900 border border-slate-800 text-slate-200' 
                    : 'bg-govsaffron/20 border border-govsaffron/30 text-govsaffron-light'
                }`}>
                  {msg.text}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="flex gap-2">
                <div className="w-6 h-6 rounded-full bg-govsaffron/20 text-govsaffron flex items-center justify-center">
                  <Bot size={12} />
                </div>
                <div className="bg-slate-900 border border-slate-800 px-3 py-2 rounded-xl flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0ms' }}></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '150ms' }}></span>
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '300ms' }}></span>
                </div>
              </div>
            )}
            <div ref={messageEndRef} />
          </div>

          {/* Suggested Prompts */}
          {messages.length <= 1 && (
            <div className="px-3 pb-2 flex flex-wrap gap-1">
              {suggestedPrompts.map((prompt, i) => (
                <button
                  key={i}
                  onClick={() => handleSendMessage(prompt)}
                  className="text-[9px] px-2 py-1 bg-slate-900 border border-slate-800 hover:border-govsaffron/40 text-slate-400 hover:text-govsaffron rounded-full transition"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <div className="px-3 pb-3 pt-1 border-t border-slate-800">
            <div className="flex gap-2">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage(inputValue)}
                placeholder="Ask about disease outbreaks..."
                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-govsaffron/50 transition"
              />
              <button
                onClick={() => handleSendMessage(inputValue)}
                className="w-8 h-8 bg-govsaffron rounded-lg flex items-center justify-center text-white hover:opacity-90 transition"
              >
                <Send size={12} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
