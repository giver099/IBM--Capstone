import { marked } from 'https://cdn.jsdelivr.net/npm/marked/lib/marked.esm.js';
import hljs from 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/es/highlight.min.js';

// Configure marked to use highlight.js for syntax highlighting
marked.setOptions({
  highlight: function(code, lang) {
    const language = hljs.getLanguage(lang) ? lang : 'plaintext';
    return hljs.highlight(code, { language }).value;
  },
  langPrefix: 'hljs language-', // for CSS classes
  gfm: true,
  breaks: true,
});

// ultra-simple frontend
const chatEl = document.getElementById('chat');
const form = document.getElementById('form');
const input = document.getElementById('msg');

const messages = [
  { role: 'system', content: 'You are Granite Chat, a helpful assistant. Please format your responses using Markdown.' }
];

function add(role, text) {
  const messageWrapper = document.createElement('div');
  messageWrapper.classList.add('message', role);

  const roleEl = document.createElement('div');
  roleEl.classList.add('role');
  roleEl.textContent = role;

  const bubble = document.createElement('div');
  bubble.classList.add('bubble');
  bubble.textContent = text; // Start with plain text

  messageWrapper.appendChild(roleEl);
  messageWrapper.appendChild(bubble);
  chatEl.appendChild(messageWrapper);
  chatEl.scrollTop = chatEl.scrollHeight;
  return messageWrapper;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const userText = input.value.trim();
  if (!userText) return;
  add('user', userText);
  messages.push({ role: 'user', content: userText });
  input.value = '';

  // Add a temporary "thinking" bubble
  const assistantMsgEl = add('assistant', '');
  assistantMsgEl.querySelector('.bubble').innerHTML = '<div class="thinking-bubble"><span></span><span></span><span></span></div>';

  try {
    const res = await fetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages })
    });
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({ error: 'An unknown server error occurred.' }));
      throw new Error(errorData.error || `HTTP error! status: ${res.status}`);
    }

    const data = await res.json();
    const reply = data.choices[0].message.content;

    // Update the bubble with the real, Markdown-parsed reply
    const bubble = assistantMsgEl.querySelector('.bubble');
    bubble.innerHTML = marked.parse(reply);

    // Add copy buttons and highlight code blocks
    bubble.querySelectorAll('pre').forEach((pre) => {
      const code = pre.querySelector('code');
      if (!code) { return; }

      hljs.highlightElement(code);

      const copyButton = document.createElement('button');
      copyButton.className = 'copy-btn';
      copyButton.textContent = 'Copy';
      pre.appendChild(copyButton);

      copyButton.addEventListener('click', () => {
        navigator.clipboard.writeText(code.innerText).then(() => {
          copyButton.textContent = 'Copied!';
          copyButton.classList.add('copied');
          setTimeout(() => {
            copyButton.textContent = 'Copy';
            copyButton.classList.remove('copied');
          }, 2000);
        }).catch(err => {
          console.error('Failed to copy text: ', err);
        });
      });
    });

    messages.push({ role: 'assistant', content: reply });
  } catch (error) {
    console.error('Error:', error);
    assistantMsgEl.classList.remove('assistant');
    assistantMsgEl.classList.add('error');
    assistantMsgEl.querySelector('.role').textContent = 'system';
    assistantMsgEl.querySelector('.bubble').textContent = `Error: ${error.message}`;
  }
  chatEl.scrollTop = chatEl.scrollHeight;
});