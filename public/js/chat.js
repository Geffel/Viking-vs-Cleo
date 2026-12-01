import { CHAT_HISTORY_LIMIT, CHAT_MAX_MESSAGE_LENGTH, MATCH_PHASES } from '/shared/constants.js';

export class MatchChat {
  constructor({ send, selfId, canUse = () => true, onGameTypingChange = () => {} }) {
    this.send = send;
    this.selfId = selfId;
    this.canUse = canUse;
    this.onGameTypingChange = onGameTypingChange;
    this.view = 'lobby';
    this.match = null;
    this.messages = [];
    this.gameTyping = false;

    this.lobby = chatElements('lobby');
    this.game = chatElements('game');
    this.lobby.form?.addEventListener('submit', (event) => this.submitLobby(event));
    this.game.form?.addEventListener('submit', (event) => this.submitGame(event));
    window.addEventListener('keydown', (event) => this.onKeyDown(event), true);
  }

  setView(view, match = this.match) {
    this.view = view;
    this.setMatch(match);
    if (this.lobby.root) this.lobby.root.hidden = !match;
    if (this.game.root) this.game.root.hidden = view !== 'game' || !match;
    if (view !== 'game' && this.gameTyping) this.closeGame(false);
  }

  setMatch(match) {
    const changedMatch = String(match?.id ?? '') !== String(this.match?.id ?? '');
    this.match = match ?? null;
    if (changedMatch) {
      this.lobby.input.value = '';
      this.game.input.value = '';
      if (this.gameTyping) this.closeGame(false);
    }
    this.messages = cleanMessages(match?.chatMessages);
    this.render();
  }

  receive({ matchId, message }) {
    if (!this.match || String(matchId) !== String(this.match.id) || !validMessage(message)) return;
    if (!this.messages.some((row) => row.id === message.id)) this.messages.push(message);
    if (this.messages.length > CHAT_HISTORY_LIMIT) this.messages.splice(0, this.messages.length - CHAT_HISTORY_LIMIT);
    this.render();
  }

  onKeyDown(event) {
    if (!this.match || !this.canUse()) return;
    if (this.view === 'game') {
      if (event.key === 'Enter' && !event.ctrlKey && !event.altKey && !event.metaKey) {
        event.preventDefault();
        event.stopPropagation();
        if (this.gameTyping) this.submitGame();
        else this.openGame();
      } else if (event.key === 'Escape' && this.gameTyping) {
        event.preventDefault();
        event.stopPropagation();
        this.closeGame(false);
      }
      return;
    }

    const lobbyActive = this.view === 'matchRoom' && this.match.phase === MATCH_PHASES.matchLobby;
    if (!lobbyActive || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target === this.lobby.input) {
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        this.submitLobby();
      }
      return;
    }
    if (event.key === 'Enter' && this.lobby.input.value.trim()) {
      event.preventDefault();
      event.stopPropagation();
      this.submitLobby();
      return;
    }
    if (isEditable(event.target) || event.key.length !== 1) return;

    event.preventDefault();
    event.stopPropagation();
    this.lobby.input.focus();
    const start = this.lobby.input.selectionStart ?? this.lobby.input.value.length;
    const end = this.lobby.input.selectionEnd ?? start;
    const available = CHAT_MAX_MESSAGE_LENGTH - (this.lobby.input.value.length - (end - start));
    if (available > 0) this.lobby.input.setRangeText(event.key.slice(0, available), start, end, 'end');
  }

  submitLobby(event) {
    event?.preventDefault?.();
    if (!this.match) return;
    if (this.sendValue(this.lobby.input.value)) this.lobby.input.value = '';
    this.lobby.input.focus();
  }

  submitGame(event) {
    event?.preventDefault?.();
    if (!this.gameTyping) return;
    const sent = this.sendValue(this.game.input.value);
    if (sent) this.game.input.value = '';
    this.closeGame(false);
  }

  sendValue(value) {
    const text = String(value ?? '').trim();
    if (!text || text.length > CHAT_MAX_MESSAGE_LENGTH) return false;
    this.send(text);
    return true;
  }

  openGame() {
    if (this.gameTyping || !this.match) return;
    this.gameTyping = true;
    this.game.root.classList.add('typing');
    this.onGameTypingChange(true);
    this.game.input.focus();
  }

  closeGame(clear = false) {
    if (clear) this.game.input.value = '';
    if (!this.gameTyping) return;
    this.gameTyping = false;
    this.game.root.classList.remove('typing');
    this.game.input.blur();
    this.onGameTypingChange(false);
  }

  render() {
    this.renderLog(this.lobby.log);
    this.renderLog(this.game.log);
  }

  renderLog(log) {
    if (!log) return;
    const bottom = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    const fragment = document.createDocumentFragment();
    for (const message of this.messages) {
      const row = document.createElement('div');
      row.className = 'chat-message';
      if (String(message.senderId) === String(this.selfId())) row.classList.add('mine');
      const name = document.createElement('b');
      name.textContent = message.name;
      const text = document.createElement('span');
      text.textContent = message.text;
      row.append(name, text);
      fragment.appendChild(row);
    }
    log.replaceChildren(fragment);
    if (bottom || this.messages.length <= 1) log.scrollTop = log.scrollHeight;
  }
}

function chatElements(scope) {
  return {
    root: document.getElementById(`${scope}-chat`),
    log: document.getElementById(`${scope}-chat-log`),
    form: document.getElementById(`${scope}-chat-form`),
    input: document.getElementById(`${scope}-chat-input`),
  };
}

function cleanMessages(messages) {
  return (Array.isArray(messages) ? messages : []).filter(validMessage).slice(-CHAT_HISTORY_LIMIT);
}

function validMessage(message) {
  return !!message
    && Number.isSafeInteger(message.id)
    && (typeof message.senderId === 'string' || Number.isSafeInteger(message.senderId))
    && typeof message.name === 'string'
    && typeof message.text === 'string';
}

function isEditable(target) {
  return target instanceof HTMLInputElement
    || target instanceof HTMLTextAreaElement
    || target instanceof HTMLSelectElement
    || target?.isContentEditable;
}
