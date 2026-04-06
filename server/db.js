const mongoose = require('mongoose');

mongoose.connect('mongodb://127.0.0.1:27017/eli_database', {
  serverSelectionTimeoutMS: 2000
}).then(() => console.log('ELI Database (MongoDB) connected successfully.'))
  .catch(err => console.error('ELI Database connection error (Offline Mode Active)'));

// Chat History Schema
const ChatHistorySchema = new mongoose.Schema({
  role: { type: String, required: true }, // 'user' or 'assistant'
  content: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

// User Instructions Memory Schema
const MemorySchema = new mongoose.Schema({
  instruction: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

const ChatHistory = mongoose.model('ChatHistory', ChatHistorySchema);
const Memory = mongoose.model('Memory', MemorySchema);

module.exports = { ChatHistory, Memory };
