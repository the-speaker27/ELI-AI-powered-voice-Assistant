import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { FaMicrophone, FaMicrophoneSlash, FaPaperPlane, FaLaptop } from 'react-icons/fa';
import { SiOllama } from 'react-icons/si';

function App() {
  const [messages, setMessages] = useState([
    { role: 'assistant', text: 'Hello, I am ELI. Fetching connection...' }
  ]);
  const [isListening, setIsListening] = useState(false);
  const [inputText, setInputText] = useState('');
  const [language, setLanguage] = useState('en');
  const [systemStatus, setSystemStatus] = useState('Connected');
  const [isLoading, setIsLoading] = useState(false);
  
  const [pendingAction, setPendingAction] = useState(null);

  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const keepListeningRef = useRef(false);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Load History
  useEffect(() => {
    axios.get('http://localhost:5000/api/history')
      .then(res => {
        if (res.data.history && res.data.history.length > 0) {
          setMessages(res.data.history.map(item => ({ role: item.role, text: item.content })));
        } else {
          setMessages([{ role: 'assistant', text: 'Hello! All systems online. How can I help you today?' }]);
        }
      })
      .catch(err => {
         console.error('History load error:', err);
      });
  }, []);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false; // Works better to chunk sentences and manual restart
      recognition.interimResults = false;
      recognition.lang = language === 'en' ? 'en-US' : 'hi-IN';

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setInputText(transcript);
        handleSend(transcript);
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error', event.error);
        if (event.error === 'not-allowed') {
           keepListeningRef.current = false;
           setIsListening(false);
        }
      };

      recognition.onend = () => {
        if (keepListeningRef.current) {
          try {
            recognition.start();
          } catch (e) {}
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;
    }
  }, [language]);

  const toggleLanguage = () => setLanguage(prev => prev === 'en' ? 'hi' : 'en');

  const toggleListening = () => {
    // If we start/stop listening, immediately CANCEL ANY ONGOING SPEECH
    window.speechSynthesis.cancel();
    
    if (isListening) {
      keepListeningRef.current = false;
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      keepListeningRef.current = true;
      try {
        recognitionRef.current?.start();
        setIsListening(true);
      } catch (e) { console.error(e); }
    }
  };

  const speak = (text) => {
    window.speechSynthesis.cancel(); // Stop anything previously playing
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    let selectedVoice = null;
    if (language === 'hi') {
      selectedVoice = voices.find(v => v.lang.includes('hi')) || voices[0];
    } else {
      selectedVoice = voices.find(v => (v.name.includes('Female') || v.name.includes('Samantha') || v.name.includes('Neerja') || v.name.includes('Google UK English Female'))) || voices[0];
    }
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.lang = language === 'hi' ? 'hi-IN' : 'en-US';
    synth.speak(utterance);
  };

  const executeConfirmedAction = async (isConfirmed) => {
    if (!pendingAction) return;

    if (!isConfirmed) {
      setMessages(prev => [...prev, { role: 'assistant', text: 'Action cancelled.' }]);
      speak('Action cancelled.');
      setPendingAction(null);
      return;
    }

    setIsLoading(true);
    try {
      const response = await axios.post('http://localhost:5000/api/system/exec', {
        command: pendingAction.pendingCommand,
        payload: pendingAction.pendingPayload
      });
      const reply = response.data.reply;
      setMessages(prev => [...prev, { role: 'assistant', text: reply }]);
      speak(reply);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
      setPendingAction(null);
    }
  };

  const handleSend = async (textToSend = inputText) => {
    if (!textToSend.trim()) return;
    
    // Auto-interrupt any current speech if user sends a raw message manually
    window.speechSynthesis.cancel();

    if (pendingAction) {
      const lowerText = textToSend.toLowerCase();
      if (lowerText.includes('yes') || lowerText.includes('confirm') || lowerText.includes('do it')) {
        executeConfirmedAction(true);
        setInputText('');
        return;
      }
      if (lowerText.includes('no') || lowerText.includes('cancel') || lowerText.includes('stop')) {
        executeConfirmedAction(false);
        setInputText('');
        return;
      }
    }

    setMessages(prev => [...prev, { role: 'user', text: textToSend }]);
    setInputText('');
    setIsLoading(true);

    try {
      const response = await axios.post('http://localhost:5000/api/chat', { prompt: textToSend, lang: language });
      const { reply, action, pendingCommand, pendingPayload } = response.data;
      
      setMessages(prev => [...prev, { role: 'assistant', text: reply }]);
      speak(reply);

      if (action === 'CONFIRMATION_REQUIRED') {
        setPendingAction({ message: reply, pendingCommand, pendingPayload });
      }
      
    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, { role: 'assistant', text: 'Error connecting to backend services.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0f19] text-gray-100 font-sans">
      <header className="p-5 flex justify-between items-center bg-gray-900/60 backdrop-blur border-b border-gray-800">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="absolute inset-0 bg-cyan-500 rounded-full blur-md opacity-20"></div>
            <div className="w-10 h-10 rounded-full bg-cyan-600 flex items-center justify-center relative z-10 font-bold border border-cyan-400">ELI</div>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400">ELI CORE</h1>
            <p className="text-xs text-gray-400 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,1)]"></span>
              {systemStatus}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <button 
            onClick={() => { window.speechSynthesis.cancel(); setMessages(prev => [...prev, {role:'assistant', text:'Audio interrupted.'}]); }}
            className="px-3 py-1 rounded-full text-xs font-semibold bg-red-900/40 text-red-300 border border-red-700 hover:bg-red-800/50 transition-colors"
          >
            STOP SPEECH
          </button>
          <button 
            onClick={toggleLanguage}
            className="px-3 py-1 rounded-full text-xs font-semibold uppercase bg-gray-800 border border-gray-600 hover:border-cyan-400 transition-colors"
          >
            {language === 'en' ? 'EN' : 'हिंदी'}
          </button>
          
          <div className="flex gap-2">
            <span className="p-2 bg-gray-800 rounded-lg text-green-400 border border-gray-700" title="Laptop Control Active"><FaLaptop size={16} /></span>
            <span className="p-2 bg-gray-800 rounded-lg text-purple-400 border border-gray-700" title="Ollama API Active"><SiOllama size={16} /></span>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 container mx-auto max-w-4xl relative">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-2xl p-4 shadow-lg ${
              msg.role === 'user' 
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-br-none' 
                : 'bg-gray-800 border border-gray-700 text-gray-200 rounded-bl-none shadow-cyan-900/10'
            }`}>
              <p className="whitespace-pre-line text-[15px] leading-relaxed">{msg.text}</p>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-gray-800 border border-gray-700 text-gray-200 rounded-2xl rounded-bl-none p-4 flex gap-1 items-center">
              <div className="w-2 h-2 bg-cyan-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
              <div className="w-2 h-2 bg-cyan-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
              <div className="w-2 h-2 bg-cyan-400 rounded-full animate-bounce"></div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />

        {pendingAction && (
          <div className="absolute inset-x-0 bottom-0 mb-4 mx-4 md:mx-auto max-w-lg bg-red-900/40 border border-red-500/50 p-5 rounded-2xl backdrop-blur-xl shadow-2xl flex flex-col items-center animate-pulse-fast z-50">
            <p className="text-red-100 font-semibold mb-4 text-center">{pendingAction.message}</p>
            <div className="flex gap-4">
              <button 
                onClick={() => executeConfirmedAction(true)}
                className="px-6 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold shadow-lg transition-colors"
               > Confirm </button>
              <button 
                onClick={() => executeConfirmedAction(false)}
                className="px-6 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg font-bold shadow-lg transition-colors"
               > Cancel </button>
            </div>
          </div>
        )}
      </main>

      <footer className="p-4 md:p-6 bg-gray-900/80 backdrop-blur border-t border-gray-800">
        <div className="max-w-4xl mx-auto flex items-center gap-3 relative">
          <button 
            onClick={toggleListening}
            className={`w-14 h-14 shrink-0 rounded-full flex items-center justify-center transition-all ${
              isListening ? 'bg-red-500 text-white pulse-animation hover:bg-red-600' : 'bg-cyan-600 text-white hover:bg-cyan-500 hover:shadow-[0_0_15px_rgba(6,182,212,0.5)]'
            }`}
          >
            {isListening ? <FaMicrophoneSlash size={22} /> : <FaMicrophone size={22} />}
          </button>
          <div className="flex-1 relative">
            <input 
              type="text" 
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder={isListening ? "Listening..." : "Type a command or speak..."}
              className="w-full bg-gray-800 border border-gray-700 rounded-xl px-5 py-4 text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all shadow-inner"
            />
          </div>
          <button 
            onClick={() => handleSend()}
            disabled={!inputText.trim()}
            className="w-14 h-14 shrink-0 bg-blue-600 text-white rounded-xl flex items-center justify-center hover:bg-blue-500 hover:shadow-[0_0_15px_rgba(37,99,235,0.5)] transition-all disabled:opacity-50 disabled:hover:bg-blue-600 disabled:hover:shadow-none"
          >
            <FaPaperPlane size={20} className="ml-1" />
          </button>
        </div>
      </footer>
    </div>
  );
}

export default App;
