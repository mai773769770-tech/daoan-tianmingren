/* One select controller per document, including embedded chapters. */
(() => {
  'use strict';
  const selector = 'select:not([multiple])';
  const supported = el => el instanceof HTMLSelectElement && !el.multiple && el.size <= 1;
  const list = document.createElement('div');
  list.id = 'ui-select-listbox';
  list.className = 'ui-select-list';
  list.hidden = true;
  list.setAttribute('role', 'listbox');
  const canPopover = typeof list.showPopover === 'function';
  if (canPopover) list.setAttribute('popover', 'manual');

  let control = null;
  let activeIndex = -1;
  let selectedIndex = -1;
  let rows = [];
  let frame = 0;
  let typed = '';
  let typedAt = 0;

  function enhance(root = document) {
    if (supported(root)) init(root);
    root.querySelectorAll?.(selector).forEach(init);
  }

  function init(select) {
    if (!supported(select) || select.hasAttribute('data-ui-select')) return;
    select.toggleAttribute('data-ui-select', true);
    select.setAttribute('aria-haspopup', 'listbox');
    select.setAttribute('aria-expanded', 'false');
    select.setAttribute('aria-controls', list.id);
  }

  function close() {
    if (!control) return;
    control.setAttribute('aria-expanded', 'false');
    control.removeAttribute('aria-activedescendant');
    control = null;
    cancelAnimationFrame(frame);
    if (canPopover && list.matches(':popover-open')) list.hidePopover();
    list.hidden = true;
    if (list.parentElement !== document.body) document.body.append(list);
  }

  function focusOption(index, scroll = true) {
    if (!rows[index] || rows[index].getAttribute('aria-disabled') === 'true') return;
    rows[activeIndex]?.classList.remove('is-active');
    activeIndex = index;
    const row = rows[index];
    row.classList.add('is-active');
    control.setAttribute('aria-activedescendant', row.id);
    if (scroll) {
      const top = row.offsetTop;
      if (top < list.scrollTop) list.scrollTop = top;
      if (top + row.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = top + row.offsetHeight - list.clientHeight;
      }
    }
  }

  function syncSelection() {
    selectedIndex = control.selectedIndex;
    rows.forEach((row, index) => row.setAttribute('aria-selected', String(index === selectedIndex)));
  }

  function render() {
    const groupHeadings = new Set();
    const content = document.createDocumentFragment();
    rows = Array.from(control.options, (option, index) => {
      const group = option.parentElement;
      if (group instanceof HTMLOptGroupElement && !groupHeadings.has(group)) {
        groupHeadings.add(group);
        const heading = document.createElement('div');
        heading.className = 'ui-select-group-title';
        heading.textContent = group.label;
        heading.setAttribute('role', 'presentation');
        heading.hidden = group.hidden;
        content.append(heading);
      }
      const row = document.createElement('div');
      row.className = 'ui-select-option';
      row.id = `${list.id}-${index}`;
      row.dataset.index = index;
      row.setAttribute('role', 'option');
      row.hidden = option.hidden || group.hidden;
      row.setAttribute('aria-disabled', String(option.disabled || !!group.disabled || row.hidden));
      const label = document.createElement('span');
      label.textContent = option.label;
      row.title = option.label;
      row.append(label);
      content.append(row);
      return row;
    });
    list.replaceChildren(content);
    syncSelection();
    activeIndex = -1;
    control.removeAttribute('aria-activedescendant');
    const initial = rows[selectedIndex]?.getAttribute('aria-disabled') === 'false'
      ? selectedIndex : rows.findIndex(row => row.getAttribute('aria-disabled') === 'false');
    focusOption(initial);
  }

  function position() {
    if (!control) return;
    if (!control.isConnected || control.matches(':disabled') || !control.getClientRects().length) {
      close();
      return;
    }
    const rect = control.getBoundingClientRect();
    const viewport = window.visualViewport;
    const leftEdge = (viewport?.offsetLeft || 0) + 8;
    const topEdge = (viewport?.offsetTop || 0) + 8;
    const rightEdge = leftEdge + (viewport?.width || innerWidth) - 16;
    const bottomEdge = topEdge + (viewport?.height || innerHeight) - 16;
    if (rect.bottom < topEdge || rect.top > bottomEdge) {
      close();
      return;
    }
    const width = Math.min(Math.max(rect.width, 180), rightEdge - leftEdge);
    const left = Math.max(leftEdge, Math.min(rect.left, rightEdge - width));
    const below = bottomEdge - rect.bottom - 4;
    const above = rect.top - topEdge - 4;
    const wanted = Math.min(260, list.scrollHeight + 2);
    const flip = below < wanted && above > below;
    list.style.width = `${width}px`;
    list.style.left = `${left}px`;
    list.style.maxHeight = `${Math.max(0, Math.min(260, flip ? above : below))}px`;
    list.style.top = `${flip ? rect.top - 4 - list.offsetHeight : rect.bottom + 4}px`;
  }

  function watchSelection() {
    if (!control) return;
    if (!control.isConnected || control.matches(':disabled')) {
      close();
      return;
    }
    // Property writes such as select.value do not emit DOM mutations.
    if (control.selectedIndex !== selectedIndex) {
      syncSelection();
      focusOption(selectedIndex);
    }
    frame = requestAnimationFrame(watchSelection);
  }

  function open(select) {
    if (select.matches(':disabled')) return;
    close();
    init(select);
    control = select;
    typed = '';
    const portal = select.closest('dialog, [role="dialog"]') || document.body;
    portal.append(list);
    list.inert = false;
    list.dataset.uiSurface = select.closest('[data-ui-surface="paper"], .as-light') ? 'paper' : 'dark';
    select.setAttribute('aria-expanded', 'true');
    list.setAttribute('aria-label', select.getAttribute('aria-label') || select.labels?.[0]?.textContent.trim() || '选项');
    list.hidden = false;
    if (canPopover) list.showPopover();
    render();
    position();
    if (control === select) select.focus({ preventScroll: true });
    frame = requestAnimationFrame(watchSelection);
  }

  function sync(select) {
    if (supported(select)) init(select);
    if (select !== control) return;
    if (select.matches(':disabled') || !select.isConnected) {
      close();
      return;
    }
    render();
    position();
  }

  function choose(index) {
    if (!control || rows[index]?.getAttribute('aria-disabled') !== 'false') return;
    const select = control;
    const changed = select.selectedIndex !== index;
    close();
    if (!changed) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function move(direction) {
    const start = activeIndex < 0 ? (direction === 1 ? -1 : rows.length) : activeIndex;
    for (let index = start + direction; index >= 0 && index < rows.length; index += direction) {
      if (rows[index].getAttribute('aria-disabled') === 'false') {
        focusOption(index);
        return;
      }
    }
  }

  document.addEventListener('pointerdown', event => {
    const select = event.target.closest?.('select');
    if (supported(select) && event.button === 0 && !select.matches(':disabled')) {
      event.preventDefault();
      select.focus({ preventScroll: true });
      if (control === select) close();
      else open(select);
    } else if (control && !list.contains(event.target)) close();
  }, true);
  document.addEventListener('click', event => {
    const select = event.target.closest?.('select');
    if (supported(select) && !select.matches(':disabled')) {
      event.preventDefault();
      if (event.detail === 0) {
        if (control === select) close();
        else open(select);
      }
    }
  }, true);
  list.addEventListener('mousedown', event => event.preventDefault());
  list.addEventListener('click', event => {
    const row = event.target.closest('[data-index]');
    if (row) choose(Number(row.dataset.index));
  });

  window.addEventListener('keydown', event => {
    const select = event.target;
    if (!supported(select) || select.matches(':disabled') || event.isComposing) return;
    const key = event.key;
    if (key === 'Tab') {
      close();
      return;
    }
    const arrows = ['ArrowDown', 'ArrowUp'];
    const activate = key === 'Enter' || key === ' ';
    const isOpen = control === select;
    const search = key.length === 1 && key !== ' ' && !event.metaKey && !event.ctrlKey && !event.altKey;
    if (!(activate || arrows.includes(key) || isOpen && (['Escape', 'Home', 'End'].includes(key) || search))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!isOpen) open(select);
    else if (activate) choose(activeIndex);
    else if (key === 'Escape') close();
    else if (arrows.includes(key)) move(key === 'ArrowDown' ? 1 : -1);
    else if (key === 'Home' || key === 'End') {
      activeIndex = -1;
      rows.forEach(row => row.classList.remove('is-active'));
      move(key === 'Home' ? 1 : -1);
    } else {
      typed = (performance.now() - typedAt < 650 ? typed : '') + key.toLocaleLowerCase();
      typedAt = performance.now();
      const index = Array.from(select.options).findIndex((option, i) =>
        rows[i].getAttribute('aria-disabled') === 'false' && option.label.toLocaleLowerCase().startsWith(typed));
      focusOption(index);
    }
  }, true);

  window.addEventListener('resize', position);
  window.addEventListener('scroll', event => {
    if (!list.contains(event.target)) position();
  }, true);
  window.visualViewport?.addEventListener('resize', position);
  window.visualViewport?.addEventListener('scroll', position);
  document.addEventListener('focusin', event => {
    if (control && event.target !== control && !list.contains(event.target)) close();
  });

  function start() {
    document.body.append(list);
    enhance();
    new MutationObserver(records => {
      let refresh = false;
      for (const record of records) {
        if (list.contains(record.target)) continue;
        for (const child of record.addedNodes) if (child.nodeType === 1) enhance(child);
        if (control && (!control.isConnected || control.contains(record.target) ||
            record.target instanceof HTMLFieldSetElement && record.target.contains(control))) refresh = true;
      }
      if (refresh) sync(control);
    }).observe(document.body, {
      subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['disabled', 'hidden', 'label', 'selected', 'value']
    });
  }
  window.DaoanSelect = { enhance, sync };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
