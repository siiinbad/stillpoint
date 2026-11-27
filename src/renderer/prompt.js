const REFERENCE_WIDTH = 840;

class PromptSurface {
  constructor(root, onResize = () => {}) {
    this.root = root;
    this.content = root.querySelector('.prompt-text');
    this.state = null;
    this.offset = 0;
    this.scale = 1;
    this.maxOffset = 0;
    this.lineHeight = 0;
    this.observer = new ResizeObserver(() => {
      if (!this.state || !this.root.clientWidth) return;
      this.measure();
      onResize();
    });
    this.observer.observe(root);
  }

  update(state) {
    const previous = this.state;
    this.state = { ...state };
    if (state.script !== previous?.script) {
      this.content.textContent = state.script;
      this.root.classList.toggle('is-empty', !state.script.trim());
    }
    this.root.classList.toggle('is-mirrored', state.mirror);
    this.root.classList.toggle('show-guide', state.guide);
    if (state.guideColor !== previous?.guideColor) {
      this.root.style.setProperty('--guide-color', state.guideColor);
    }

    if (!previous || previous.script !== state.script || previous.fontSize !== state.fontSize ||
        previous.width !== state.width) {
      this.measure();
    }
  }

  measure() {
    if (!this.root.clientWidth) return;
    this.scale = this.root.clientWidth / REFERENCE_WIDTH;
    this.content.style.width = REFERENCE_WIDTH * this.state.width / 100 + 'px';
    this.content.style.fontSize = this.state.fontSize + 'px';
    this.content.style.setProperty('--scale', this.scale);
    this.lineHeight = this.state.fontSize * 1.24;
    const textHeight = this.state.script.trim() ? this.content.getBoundingClientRect().height / this.scale : 0;
    this.maxOffset = Math.max(0, textHeight - this.lineHeight);
    this.setOffset(this.offset);
  }

  setOffset(offset) {
    this.offset = clamp(offset, 0, this.maxOffset);
    this.content.style.setProperty('--offset', -this.offset * this.scale + 'px');
    return this.offset;
  }
}
