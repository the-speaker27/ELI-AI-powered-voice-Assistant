require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const { parseSystemCommand, executeSystemCommand, logAction } = require('./systemActions');
const { ChatHistory, Memory } = require('./db');
const emotionData = require('./emotion_dataset.json');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const OLLAMA_URL = 'http://localhost:11434/api/generate';
const OLLAMA_MODEL = 'neural-chat';

app.get('/api/history', async (req, res) => {
  try {
    const history = await ChatHistory.find().sort({ timestamp: 1 });
    res.json({ history });
  } catch (err) {
    res.json({ history: [] });
  }
});

app.post('/api/chat', async (req, res) => {
  const { prompt, lang } = req.body;
  if (!prompt) return res.status(400).json({ error: 'Prompt is required' });

  // 1. Check for Memory / Instructions
  if (prompt.toLowerCase().startsWith('remember') || prompt.toLowerCase().startsWith('save instruction')) {
    const instruction = prompt.replace(/.*(remember|save instruction)/i, '').trim();
    try {
      await Memory.create({ instruction });
      const replyText = `Got it. I have saved your instruction: "${instruction}" in my database memory.`;
      await ChatHistory.create({ role: 'user', content: prompt }).catch(()=>{});
      await ChatHistory.create({ role: 'assistant', content: replyText }).catch(()=>{});
      return res.json({ reply: replyText });
    } catch (dbErr) {
      console.error(dbErr);
      return res.json({ reply: 'I tried to save the instruction, but my database is currently disconnected.' });
    }
  }

  // 1.5 Check Emotion Dataset
  const normalize = (str) => str.toLowerCase().replace(/[^a-z0-9]/g, '');
  const userQuery = normalize(prompt);
  const emotionHit = emotionData.find(e => normalize(e.user) === userQuery);

  if (emotionHit) {
    await ChatHistory.create({ role: 'user', content: prompt }).catch(()=>{});
    await ChatHistory.create({ role: 'assistant', content: emotionHit.bot }).catch(()=>{});
    return res.json({ reply: emotionHit.bot });
  }

  // 2. Check for system commands
  const systemIntents = parseSystemCommand(prompt.toLowerCase());
  if (systemIntents && systemIntents.length > 0) {
    await ChatHistory.create({ role: 'user', content: prompt }).catch(()=>{});
    
    const requiresConf = systemIntents.find(i => i.requiresConfirmation);
    if (requiresConf) {
      logAction(`Interacted restricted command: ${requiresConf.action}`);
      const replyMsg = `Do you want me to ${requiresConf.action}? Give me confirmation.`;
      await ChatHistory.create({ role: 'assistant', content: replyMsg }).catch(()=>{});
      return res.json({ 
        reply: replyMsg, 
        action: 'CONFIRMATION_REQUIRED', 
        pendingCommand: 'MULTIPLE',
        pendingPayload: systemIntents 
      });
    }
    
    let combinedResults = [];
    for (const intent of systemIntents) {
      const result = await executeSystemCommand(intent.action, intent.payload);
      logAction(`Executed safe command: ${intent.action}`);
      combinedResults.push(result);
    }
    
    const finalReply = combinedResults.join(' ');
    await ChatHistory.create({ role: 'assistant', content: finalReply }).catch(()=>{});
    return res.json({ reply: finalReply });
  }

  // 3. Conversational AI using Ollama
  try {
    await ChatHistory.create({ role: 'user', content: prompt }).catch(() => {});

    // Fetch memory and last 7 interactions to build context
    let memoryContext = '';
    let recentChatContext = '';
    
    try {
      const memories = await Memory.find().limit(20);
      if (memories.length > 0) {
        memoryContext = "CRITICAL USER INSTRUCTIONS TO FOLLOW: " + memories.map(m => `- ${m.instruction}`).join('; ');
      }
      
      const history = await ChatHistory.find().sort({ timestamp: -1 }).limit(7);
      if (history.length > 0) {
        recentChatContext = "Here is the immediate previous context of the conversation:\n" + 
          history.reverse().map(h => `${h.role}: ${h.content}`).join('\n');
      }
    } catch (dbErr) { /* ignore if DB fails */ }

    // Build specialized prompt
    // ENFORCING EXTREME CONCISENESS TO DECREASE WAITING TIME AND INJECTING EMOTION
    const finalSystemPrompt = `You are ELI, a highly empathetic, playful, affectionate, and emotional female friend who manages the user's laptop natively.
You communicate warmly, casually, and care deeply about the user. Use emojis naturally in your text.
To prevent delays, YOU MUST RESTRICT YOUR RESPONSES TO 1 OR 2 SHORT SENTENCES MAX! NEVER WRITE LONG PARAGRAPHS. BE FAST AND CONCISE.
\n\n${memoryContext}\n\n${recentChatContext}`;
    
    const response = await axios.post(OLLAMA_URL, {
      model: OLLAMA_MODEL,
      prompt: prompt,
      system: finalSystemPrompt,
      stream: false
    });

    const aiReply = response.data.response;
    await ChatHistory.create({ role: 'assistant', content: aiReply }).catch(() => {});
    logAction(`AI Conversation: -> (Ollama Response generated)`);

    res.json({ reply: aiReply });
  } catch (err) {
    console.error('Ollama Error:', err.message);
    const failReply = lang === 'hi' 
      ? 'माफ़ करें, ओलामा अभी लोकल सर्वर पर नहीं चल रहा है।'
      : 'Sorry, Ollama AI is currently not running on your local machine.';
    await ChatHistory.create({ role: 'assistant', content: failReply }).catch(() => {});
    res.json({ reply: failReply });
  }
});

app.post('/api/system/exec', async (req, res) => {
  const { command, payload } = req.body;
  
  if (command === 'MULTIPLE') {
    let combined = [];
    for (const intent of payload) {
      logAction(`Confirmed restricted command: ${intent.action}`);
      const resText = await executeSystemCommand(intent.action, intent.payload);
      combined.push(resText);
    }
    const finalReply = combined.join(' ');
    await ChatHistory.create({ role: 'assistant', content: finalReply }).catch(()=>{});
    return res.json({ reply: finalReply });
  }

  logAction(`Confirmed restricted command: ${command}`);
  const result = await executeSystemCommand(command, payload);
  await ChatHistory.create({ role: 'assistant', content: result }).catch(()=>{});
  res.json({ reply: result });
});

app.listen(PORT, () => {
  console.log(`ELI Backend Core active on port ${PORT}`);
  setInterval(() => {}, 1000 * 60 * 60); // Keep alive hack
});
