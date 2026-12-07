(() => {
  if (window.__lunaCapture) return;

  const LUNA_CSS = `
.luna{position:relative;display:inline-block;width:1em;height:1em;flex:none;vertical-align:middle}
.luna-body{position:absolute;inset:4%;background:#FFC23A;border-radius:24%;transform-origin:50% 60%}
.luna-eyes{position:absolute;left:0;right:0;top:42%;display:flex;justify-content:center;gap:.2em}
.luna-eyes span{display:block;width:.075em;height:.16em;border-radius:.04em;background:#000}
.luna.is-capturing .luna-body{animation:luna-morph 3.2s cubic-bezier(.45,0,.25,1) infinite}
.luna.is-capturing .luna-eyes{animation:luna-look 3.2s cubic-bezier(.45,0,.25,1) infinite}
.luna.is-done .luna-body{animation:luna-hop 1.6s cubic-bezier(.3,1.5,.5,1) 2}
.luna.is-done .luna-eyes{animation:luna-hop-eyes 1.6s cubic-bezier(.3,1.5,.5,1) 2}
.luna.is-done .luna-eyes span{width:.12em;height:.07em;background:transparent;border:.04em solid #000;border-bottom:0;border-radius:.12em .12em 0 0}
@keyframes luna-morph{0%,100%{border-radius:24%;transform:none}14%{border-radius:50%;transform:scale(.94)}28%{border-radius:50%;transform:translateY(-12%) scale(.9,1.06)}40%{border-radius:50% 50% 46% 46%/40% 40% 60% 60%;transform:translateY(5%) scale(1.14,.82)}54%{border-radius:63% 37% 54% 46%/43% 56% 44% 57%;transform:rotate(10deg)}68%{border-radius:0 50% 50% 50%;transform:rotate(45deg) scale(.84)}82%{border-radius:50% 50% 18% 18%/64% 64% 20% 20%;transform:translateY(6%) scale(1.08,.86)}}
@keyframes luna-look{0%,100%{transform:none}14%{transform:translateY(-.01em)}28%{transform:translateY(-.11em)}40%{transform:translateY(.04em) scaleY(.7)}54%{transform:translateX(.03em)}68%{transform:translateY(.05em)}82%{transform:translateY(.06em)}}
@keyframes luna-hop{0%,100%{transform:none}12%{transform:translateY(4%) scale(1.1,.88)}30%{transform:translateY(-18%) scale(.94,1.06)}48%{transform:scale(1.06,.94)}60%{transform:none}}
@keyframes luna-hop-eyes{0%,100%{transform:none}12%{transform:translateY(.03em)}30%{transform:translateY(-.16em)}48%{transform:none}}
@media (prefers-reduced-motion:reduce){.luna *{animation:none!important}}
`;

  const UI_CSS = `
:host{all:initial}
*{box-sizing:border-box}
.lc{font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard","Segoe UI","Noto Sans KR",system-ui,sans-serif;color:#15171A;line-height:1.4;-webkit-font-smoothing:antialiased;font-size:13px}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
button{font:inherit;color:inherit}
.toast{position:fixed;top:24px;right:24px;max-width:360px;display:flex;align-items:center;gap:12px;padding:12px 18px 12px 12px;border-radius:14px;background:#FFF6E2;box-shadow:0 12px 32px rgba(21,23,26,.22);font-size:14px;font-weight:600;pointer-events:auto}
.toast.error{background:#FDECEC;color:#8A1C1C}
.toast.info{background:#fff}
.box{position:fixed;border:2px solid #2D5BFF;border-radius:3px;background:rgba(45,91,255,.08);pointer-events:none;display:none}
.label{position:fixed;height:24px;padding:0 8px;border-radius:6px;background:#2D5BFF;color:#fff;font-size:12px;display:none;align-items:center;gap:8px;white-space:nowrap;pointer-events:none}
.label .size{opacity:.85}
.toolbar{position:fixed;top:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:14px;height:44px;padding:0 6px 0 14px;border-radius:22px;background:#15171A;color:#fff;font-size:13px;box-shadow:0 8px 24px rgba(21,23,26,.24);white-space:nowrap;pointer-events:auto;cursor:default}
.toolbar-title{display:flex;align-items:center;gap:8px;font-weight:600}
.sep{width:1px;height:18px;background:#3A3E45}
.hint{display:flex;align-items:center;gap:6px;color:#C3C7CF}
kbd{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:#fff;border:1px solid #4A4F57;border-radius:4px;padding:2px 6px}
.close{width:32px;height:32px;border:0;border-radius:16px;background:#2A2E34;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}
.close:hover{background:#3A3E45}
.crumbs{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);display:none;align-items:center;gap:4px;height:40px;padding:0 6px;border-radius:10px;background:#fff;border:1px solid #D5D8DE;box-shadow:0 6px 20px rgba(21,23,26,.12);font-size:12px;white-space:nowrap;pointer-events:auto;max-width:calc(100vw - 32px);overflow:hidden}
.crumb{height:30px;padding:0 8px;border:0;border-radius:6px;background:transparent;color:#5B616B;cursor:pointer}
.crumb:hover{background:#F1F3F4}
.crumb[aria-current="true"]{background:#EAF0FF;color:#1E3FC2;font-weight:500}
.chev{color:#B0B5BD}
`;


  const SCROLLBAR_CSS = 'html{scrollbar-width:none!important}html::-webkit-scrollbar,body::-webkit-scrollbar{display:none!important}';

  let host = null;
  let root = null;
  let saved = null;
  let hiddenFixed = [];
  let pickedElement = null;
  let scrollbarStyle = null;
  let picker = null;
  let toastTimer = 0;

  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const settleFrames = async () => {
    await nextFrame();
    await nextFrame();
    await sleep(40);
  };

  function h(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value);
    }
    for (const child of [].concat(children)) {
      if (child != null) node.append(child);
    }
    return node;
  }

  function luna(size, state) {
    return h('span', { class: `luna is-${state}`, 'aria-hidden': 'true', style: `font-size:${size}px` }, [
      h('span', { class: 'luna-body' }),
      h('span', { class: 'luna-eyes' }, [h('span'), h('span')]),
    ]);
  }

  function closeIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M6 6l12 12M18 6 6 18');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2.4');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('fill', 'none');
    svg.append(path);
    return svg;
  }

  function ensureRoot() {
    if (host?.isConnected) return root;
    host = document.createElement('luna-capture-ui');
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;display:block;';
    root = host.attachShadow({ mode: 'open' });
    root.append(h('style', { text: LUNA_CSS + UI_CSS }));
    document.documentElement.append(host);
    return root;
  }

  function releaseRootIfIdle() {
    if (host && !picker && !root.querySelector('.toast')) {
      host.remove();
      host = null;
      root = null;
    }
  }

  function viewportSize() {
    const html = document.documentElement;
    const standards = document.compatMode === 'CSS1Compat';
    return {
      width: (standards ? html.clientWidth : document.body?.clientWidth) || window.innerWidth,
      height: (standards ? html.clientHeight : document.body?.clientHeight) || window.innerHeight,
    };
  }

  function documentSize() {
    const html = document.documentElement;
    const body = document.body;
    const scroller = document.scrollingElement || html;
    return {
      width: Math.max(scroller.scrollWidth, body?.scrollWidth ?? 0, html.clientWidth),
      height: Math.max(scroller.scrollHeight, body?.scrollHeight ?? 0, html.clientHeight),
    };
  }

  function describe(element) {
    const tag = element.tagName.toLowerCase();
    if (element.id) return `${tag}#${element.id}`.slice(0, 40);
    const className = typeof element.className === 'string' ? element.className.trim().split(/\s+/)[0] : '';
    return className ? `${tag}.${className}`.slice(0, 40) : tag;
  }

  function prepare() {
    const html = document.documentElement;
    const body = document.body;
    saved = {
      x: window.scrollX,
      y: window.scrollY,
      htmlBehavior: [html.style.getPropertyValue('scroll-behavior'), html.style.getPropertyPriority('scroll-behavior')],
      bodyBehavior: body ? [body.style.getPropertyValue('scroll-behavior'), body.style.getPropertyPriority('scroll-behavior')] : null,
    };
    html.style.setProperty('scroll-behavior', 'auto', 'important');
    body?.style.setProperty('scroll-behavior', 'auto', 'important');
    scrollbarStyle = document.createElement('style');
    scrollbarStyle.textContent = SCROLLBAR_CSS;
    document.documentElement.append(scrollbarStyle);

    const viewport = viewportSize();
    const page = documentSize();
    return {
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      documentWidth: page.width,
      documentHeight: page.height,
      maxScrollX: Math.max(0, page.width - viewport.width),
      maxScrollY: Math.max(0, page.height - viewport.height),
      devicePixelRatio: window.devicePixelRatio || 1,
    };
  }

  const SKIPPED_TEXT_PARENTS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
  const SKIPPED_INPUT_TYPES = new Set(['hidden', 'checkbox', 'radio', 'submit', 'button', 'reset', 'range', 'color', 'file', 'image']);
  const SENSITIVE_AUTOCOMPLETE = /\b(email|tel|name|given-name|family-name|username|street-address|address-line\d|postal-code|cc-number|cc-csc|bday|one-time-code)\b/;

  function plainRect(rect) {
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  }

  function detectPii(keywords = []) {
    const { findPii, maskHint } = globalThis.LunaPii;
    const viewport = viewportSize();
    const inViewport = (rect) =>
      rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < viewport.height && rect.left < viewport.width;
    const visible = (element) => {
      if (!element) return false;
      const style = getComputedStyle(element);
      return style.visibility !== 'hidden' && style.display !== 'none';
    };
    const results = [];
    if (!document.body) return results;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.data.trim().length >= 2 && !SKIPPED_TEXT_PARENTS.has(node.parentElement?.tagName) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
    });
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const matches = findPii(node.data, keywords);
      if (matches.length === 0 || !visible(node.parentElement)) continue;
      for (const match of matches) {
        range.setStart(node, match.start);
        range.setEnd(node, match.end);
        const rects = [...range.getClientRects()].filter(inViewport).map(plainRect);
        if (rects.length) results.push({ kind: match.kind, hint: maskHint(node.data.slice(match.start, match.end)), rects });
      }
    }

    for (const field of document.querySelectorAll('input, textarea')) {
      const value = field.value;
      const type = (field.getAttribute('type') || 'text').toLowerCase();
      if (!value || SKIPPED_INPUT_TYPES.has(type)) continue;
      const sensitive =
        type === 'password' ||
        type === 'email' ||
        type === 'tel' ||
        SENSITIVE_AUTOCOMPLETE.test(field.getAttribute('autocomplete') || '') ||
        findPii(value, keywords).length > 0;
      if (!sensitive || !visible(field)) continue;
      const rect = field.getBoundingClientRect();
      if (!inViewport(rect)) continue;
      results.push({ kind: 'input', hint: type === 'password' ? '비밀번호' : maskHint(value), rects: [plainRect(rect)] });
    }
    return results;
  }

  function pickedRect() {
    if (!pickedElement?.isConnected) return null;
    const rect = pickedElement.getBoundingClientRect();
    return { left: rect.left + window.scrollX, top: rect.top + window.scrollY, width: rect.width, height: rect.height };
  }

  async function scrollTo(x, y) {
    window.scrollTo(x, y);
    await settleFrames();
    return { scrollX: window.scrollX, scrollY: window.scrollY };
  }

  function hideFixed() {
    const nodes = document.body ? document.body.getElementsByTagName('*') : [];
    for (const node of nodes) {
      const { position } = getComputedStyle(node);
      if (position !== 'fixed' && position !== 'sticky') continue;
      if (pickedElement && (node.contains(pickedElement) || pickedElement.contains(node))) continue;
      hiddenFixed.push([node, node.style.getPropertyValue('visibility'), node.style.getPropertyPriority('visibility')]);
      node.style.setProperty('visibility', 'hidden', 'important');
    }
  }

  function restoreProperty(node, name, [value, priority]) {
    if (value) node.style.setProperty(name, value, priority);
    else node.style.removeProperty(name);
  }

  function restore() {
    for (const [node, value, priority] of hiddenFixed) restoreProperty(node, 'visibility', [value, priority]);
    hiddenFixed = [];
    pickedElement = null;
    scrollbarStyle?.remove();
    scrollbarStyle = null;
    if (!saved) return;
    window.scrollTo(saved.x, saved.y);
    restoreProperty(document.documentElement, 'scroll-behavior', saved.htmlBehavior);
    if (saved.bodyBehavior && document.body) restoreProperty(document.body, 'scroll-behavior', saved.bodyBehavior);
    saved = null;
  }

  async function beforeShot() {
    if (host) host.style.visibility = 'hidden';
    await settleFrames();
  }

  function afterShot() {
    if (host) host.style.visibility = '';
  }

  async function waitForFocus(timeout = 1500) {
    const started = Date.now();
    while (!document.hasFocus() && Date.now() - started < timeout) await sleep(50);
    return document.hasFocus();
  }

  async function copyImage(dataUrl) {
    try {
      const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      await waitForFocus();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })]);
      return true;
    } catch (error) {
      console.warn('[luna-capture] clipboard', error);
      return false;
    }
  }

  function showToast(message, tone = 'done') {
    const shadow = ensureRoot();
    shadow.querySelector('.toast')?.remove();
    clearTimeout(toastTimer);
    const toast = h('div', { class: `lc toast ${tone}`, role: tone === 'error' ? 'alert' : 'status' }, [
      tone === 'error' ? null : luna(32, 'done'),
      h('span', { text: message }),
    ]);
    shadow.append(toast);
    toastTimer = setTimeout(() => {
      toast.remove();
      releaseRootIfIdle();
    }, tone === 'error' ? 4200 : 2600);
  }

  function finish(message, tone) {
    if (message) showToast(message, tone);
    else releaseRootIfIdle();
  }

  function eventInsideUi(event) {
    return host ? event.composedPath().includes(host) : false;
  }

  function positionHighlight() {
    if (!picker?.current) return;
    const { box, label } = picker;
    const rect = picker.current.getBoundingClientRect();
    Object.assign(box.style, {
      display: 'block',
      left: `${rect.left - 2}px`,
      top: `${rect.top - 2}px`,
      width: `${rect.width + 4}px`,
      height: `${rect.height + 4}px`,
    });
    label.firstChild.textContent = describe(picker.current);
    label.lastChild.textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
    label.style.display = 'flex';
    label.style.left = `${Math.max(4, Math.min(rect.left - 2, window.innerWidth - label.offsetWidth - 4))}px`;
    label.style.top = `${rect.top > 34 ? rect.top - 32 : Math.min(rect.bottom + 6, window.innerHeight - 30)}px`;
  }

  function renderCrumbs() {
    const { crumbs, current } = picker;
    crumbs.replaceChildren();
    const chain = [];
    for (let node = current; node && node !== document.documentElement; node = node.parentElement) chain.unshift(node);
    chain.slice(-4).forEach((node, index, list) => {
      if (index > 0) crumbs.append(h('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
      crumbs.append(
        h('button', {
          class: 'crumb mono',
          type: 'button',
          text: describe(node),
          'aria-current': String(node === current),
          onclick: () => select(node),
        }),
      );
      if (index === list.length - 1) crumbs.style.display = 'flex';
    });
  }

  function select(element, { keepTrail = false } = {}) {
    if (!picker || !element || element === host) return;
    if (!keepTrail) picker.trail = [];
    picker.current = element;
    positionHighlight();
    renderCrumbs();
  }

  function pick() {
    const element = picker?.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const selector = describe(element);
    const documentRect = {
      left: rect.left + window.scrollX,
      top: rect.top + window.scrollY,
      width: rect.width,
      height: rect.height,
    };
    stopPicker();
    pickedElement = element;
    chrome.runtime.sendMessage({ type: 'element-picked', rect: documentRect, selector });
  }

  function startPicker() {
    stopPicker();
    const shadow = ensureRoot();
    const box = h('div', { class: 'box' });
    const label = h('div', { class: 'label mono' }, [h('span'), h('span', { class: 'size' })]);
    const crumbs = h('nav', { class: 'crumbs', 'aria-label': '선택한 요소의 상위 경로' });
    const hint = (key, text) => h('span', { class: 'hint' }, [h('kbd', { text: key }), text]);
    const toolbar = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': '요소 선택' }, [
      h('span', { class: 'toolbar-title' }, [luna(24, 'capturing'), '요소 선택 중']),
      h('span', { class: 'sep' }),
      hint('클릭', '캡처'),
      hint('↑', '상위 요소'),
      hint('↓', '하위 요소'),
      hint('Esc', '취소'),
      h('button', { class: 'close', type: 'button', 'aria-label': '요소 선택 종료', onclick: () => stopPicker() }, closeIcon()),
    ]);
    const layer = h('div', { class: 'lc' }, [box, label, toolbar, crumbs]);
    shadow.append(layer);

    const cursor = document.createElement('style');
    cursor.textContent = '*{cursor:crosshair!important}';
    document.documentElement.append(cursor);

    const listeners = [];
    const listen = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      listeners.push(() => target.removeEventListener(type, handler, options));
    };
    const block = (event) => {
      if (eventInsideUi(event)) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    };

    listen(document, 'mousemove', (event) => {
      if (eventInsideUi(event)) return;
      const target = event.target;
      if (target instanceof Element && target !== picker.current) select(target);
    }, true);
    for (const type of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'auxclick']) listen(document, type, block, true);
    listen(document, 'click', (event) => {
      if (eventInsideUi(event)) return;
      block(event);
      pick();
    }, true);
    listen(document, 'keydown', (event) => {
      if (event.key === 'Escape') {
        block(event);
        stopPicker();
      } else if (event.key === 'ArrowUp') {
        block(event);
        const parent = picker.current?.parentElement;
        if (parent && parent !== document.documentElement) {
          picker.trail.push(picker.current);
          select(parent, { keepTrail: true });
        }
      } else if (event.key === 'ArrowDown') {
        block(event);
        const child = picker.trail.pop() || picker.current?.firstElementChild;
        if (child) select(child, { keepTrail: true });
      } else if (event.key === 'Enter') {
        block(event);
        pick();
      }
    }, true);
    listen(window, 'scroll', positionHighlight, true);
    listen(window, 'resize', positionHighlight);

    picker = { layer, box, label, crumbs, cursor, listeners, current: null, trail: [] };
  }

  function stopPicker() {
    if (!picker) return;
    picker.listeners.forEach((remove) => remove());
    picker.layer.remove();
    picker.cursor.remove();
    picker = null;
    releaseRootIfIdle();
  }

  window.__lunaCapture = {
    prepare,
    detectPii,
    pickedRect,
    scrollTo,
    hideFixed,
    restore,
    beforeShot,
    afterShot,
    copyImage,
    showToast,
    finish,
    startPicker,
    stopPicker,
  };
})();
