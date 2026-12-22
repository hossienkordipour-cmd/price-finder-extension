// The DEV build loads this in the extension's isolated world before content.js.
globalThis.piqoDevWidget = (() => {
  let page, dismissed = false, played = false;

  function navigate(url) {
    if (url === page) return;
    page = url;
    dismissed = played = false;
  }

  function mount(wrapper, openWidget, preview) {
    if (dismissed) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const scene = preview?.scene;
    const font = preview ? '' : chrome.runtime.getURL('sidebar/YekanBakhFaNum-Bold.woff2');
    wrapper.innerHTML = `
      <style>
        ${font ? `@font-face{font-family:PiqoWidget;src:url("${font}");font-weight:700;font-display:swap}` : ''}
        #piqo-widget-container {
          width:60px; height:54px; padding:0; margin:0; border:0; overflow:visible;
          user-select:none; touch-action:none; transform-origin:right center;
        }
        #piqo-widget-container.piqo-left { right:auto; left:0; transform-origin:left center }
        #piqo-widget-container button {
          all:unset; box-sizing:border-box; display:grid; place-items:center; cursor:pointer;
          touch-action:none; -webkit-tap-highlight-color:transparent;
        }
        #piqo-widget-container button:focus-visible {outline:2px solid #008d67;outline-offset:2px}
        #piqo-widget-container #piqo-main-btn {width:60px;height:54px;border-radius:27px 0 0 27px}
        #piqo-widget-container.piqo-left #piqo-main-btn {border-radius:0 27px 27px 0}
        #piqo-widget-container .piqo-tools {
          position:absolute; right:100%; top:0; padding:0 6px; height:54px;
          display:grid; gap:4px; opacity:0; visibility:hidden;
          transition:opacity .16s,visibility .16s;
        }
        #piqo-widget-container.piqo-left .piqo-tools {left:100%;right:auto}
        #piqo-widget-container:is(:hover,:has(:focus-visible),.piqo-dragging) .piqo-tools {
          opacity:1; visibility:visible;
        }
        #piqo-widget-container .piqo-tools button {
          width:25px;height:25px;border-radius:50%;color:#46544e;background:white;
          box-shadow:0 1px 4px #082e231c,0 0 0 1px #12251b0d;
        }
        #piqo-widget-container .piqo-tools svg {display:block;width:14px;height:14px;pointer-events:none}
        #piqo-widget-container #piqo-close:hover {background:#fff2f1;color:#c43731}
        #piqo-widget-container #piqo-grab {cursor:grab}
        #piqo-widget-container #piqo-grab:hover {background:#e5fff2;color:#006444}
        #piqo-widget-container.piqo-dragging button {cursor:grabbing}
        @media(prefers-reduced-motion:reduce){#piqo-widget-container .piqo-tools{transition:none}}
      </style>
      <button id="piqo-main-btn" type="button" aria-expanded="false" aria-label="باز کردن پیکو و مقایسه قیمت"><span></span></button>
      <div class="piqo-tools">
        <button type="button" id="piqo-close" aria-label="بستن موقت پیکو" title="بستن موقت پیکو">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"/></svg>
        </button>
        <button type="button" id="piqo-grab" aria-label="جابه‌جایی پیکو با کشیدن یا کلیدهای جهت" title="جابه‌جایی پیکو">
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <circle cx="5.5" cy="3" r="1.4"/><circle cx="5.5" cy="8" r="1.4"/><circle cx="5.5" cy="13" r="1.4"/>
            <circle cx="10.5" cy="3" r="1.4"/><circle cx="10.5" cy="8" r="1.4"/><circle cx="10.5" cy="13" r="1.4"/>
          </svg>
        </button>
      </div>`;

    const button = wrapper.querySelector('#piqo-main-btn');
    const grip = wrapper.querySelector('#piqo-grab');
    const art = button.firstElementChild.attachShadow({mode:'open'});
    art.innerHTML = `
      <style>
        :host {display:block;width:60px;height:54px;pointer-events:none;font:14px PiqoWidget,Yekan,Tahoma,sans-serif}
        * {box-sizing:border-box}
        .widget{display:block;position:relative;width:100%;height:100%;padding:0;border-radius:27px 0 0 27px;isolation:isolate;-webkit-tap-highlight-color:transparent}
        .coin{position:absolute;pointer-events:none}
        .coin{inset:0;display:grid;place-items:center;border-radius:inherit;transform-origin:right center;overflow:hidden;background:radial-gradient(ellipse at 36% 15%,#8dffce 0%,#3dfaa3 32%,#22ef94 65%,#11ce7b 100%);box-shadow:inset 0 1.5px 2px #d9ffedcc,inset 0 -2px 3px #068d5d40,0 0 0 .6px #099b623d,0 3px 4px #005d3e1c,0 8px 17px -5px #0c694650;transition:scale .22s}
        .coin svg{width:28px;height:28px;transform-origin:50% 70%;filter:drop-shadow(0 1px .4px #b0ffdfaa)}
        .hint{
          position:absolute;right:calc(100% + 12px);top:50%;transform:translateY(-50%);
          width:max-content;padding:8px 14px;background:#fff;color:#11231c;
          font-size:14px;font-weight:700;line-height:22px;border-radius:14px;
          filter:drop-shadow(0 1px 2px #12281f1c) drop-shadow(0 5px 10px #12281f1a);
          transform-origin:right center;opacity:0;pointer-events:none
        }
        .hint::after{
          content:"";position:absolute;right:-4px;top:14px;width:10px;height:10px;
          transform:rotate(45deg);background:inherit;border-radius:2px
        }
        :host-context(.piqo-left) .widget {border-radius:0 27px 27px 0}
        :host-context(.piqo-left) .hint {right:auto;left:calc(100% + 12px);transform-origin:left center}
        :host-context(.piqo-left) .hint::after {right:auto;left:-4px}
        :host-context(#piqo-widget-container:is(:hover,:has(:focus-visible))) .hint{visibility:hidden}
        @media(prefers-reduced-motion:no-preference){
          :host-context(#piqo-main-btn:hover) .coin {scale:1.055}
          :host-context(#piqo-main-btn:active) .coin {scale:.94}
        }
      </style>
      <span class="widget" aria-hidden="true">
        <span class="hint" dir="rtl">قیمتشو مقایسه کن</span>
        <span class="coin">
          <svg fill="black" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="68 53 129 126"><path d="M75 166C74 153 70 138 70 122C70 84 98 56 135 56C170 56 195 80 195 111C195 145 168 171 134 171C119 171 114 167 108 167C100 167 92 176 85 176Q76 176 75 166Z"/><path fill="white" d="M91 150C90 141 87 130 87 116C87 87 107 64 136 64C165 64 186 84 186 111C186 134 164 153 139 153C125 153 121 149 115 149C107 149 101 158 96 158Q92 158 91 150Z"/><path d="M124 92A12.2 12.2 0 1 1 120 98C126 102 130 95 124 92ZM155 89A12 12 0 1 1 151 96C157 100 161 92 155 89Z"/></svg>
        </span>
      </span>`;
    const element = selector => art.querySelector(selector);
    if (!scene) document.body.appendChild(wrapper);

    function stop() {
      art.getAnimations().forEach(animation => animation.cancel());
    }
    wrapper.piqoStopMotion = stop;
    const face = element('.coin svg');
    const eyes = face.lastElementChild;
    button.addEventListener('pointerenter', event => {
      if (reduced.matches || event.pointerType === 'touch' || event.buttons || eyes.getAnimations().length) return;
      face.animate({
        transform: ['none','rotate(-11deg)','rotate(-11deg)','rotate(9deg)','rotate(9deg)','none'],
        offset: [0,.22,.36,.64,.78,1],
        easing: 'cubic-bezier(.3,0,.2,1)'
      }, 900);
      eyes.animate({
        transform: ['none','translateX(-13px)','translateX(-13px)','translateX(10px)','translateX(10px)','none'],
        offset: [0,.18,.36,.60,.78,1],
        easing: 'cubic-bezier(.3,0,.2,1)'
      }, 900);
    });
    function play(speed = 1) {
      stop();
      element('.hint').animate([{opacity:1,offset:0},{opacity:1,offset:.92},{opacity:0}],{duration:2800*speed});
    }

    // Keep pointer capture on the pressed control, even across the page midpoint.
    let drag = null, moved = false;
    function bounds() {
      return scene?.getBoundingClientRect() ?? {left:0, top:0, width:innerWidth, height:innerHeight};
    }
    function place(x, y, snap) {
      const area = bounds();
      const rect = wrapper.getBoundingClientRect();
      const left = x < area.width / 2;
      const centerY = Math.max(rect.height / 2, Math.min(area.height - rect.height / 2, y));
      const centerX = Math.max(rect.width / 2, Math.min(area.width - rect.width / 2, x));
      // Preserve the preview's zoom transform and the vertical position on resize.
      const shift = rect.top + rect.height / 2 - area.top - wrapper.offsetTop;
      wrapper.style.top = ((centerY - shift) / area.height * 100) + '%';
      if (snap) {
        wrapper.classList.toggle('piqo-left', left);
        wrapper.style.left = left ? '0px' : 'auto';
        wrapper.style.right = left ? 'auto' : '0px';
      } else {
        wrapper.style.right = 'auto';
        const offset = wrapper.classList.contains('piqo-left') ? 0 : rect.width - wrapper.offsetWidth;
        wrapper.style.left = (centerX - rect.width / 2 + offset) + 'px';
      }
    }

    function start(event) {
      if (!event.isPrimary || event.button !== 0 || drag) return;
      moved = false;
      const rect = wrapper.getBoundingClientRect();
      drag = {id:event.pointerId, x:event.clientX, y:event.clientY,
        cx:rect.left + rect.width / 2, cy:rect.top + rect.height / 2};
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    button.addEventListener('pointerdown', start);
    grip.addEventListener('pointerdown', start);
    wrapper.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!moved && Math.hypot(dx,dy) < 4) return;
      if (!moved) {
        stop();
        wrapper.classList.add('piqo-dragging');
        moved = true;
      }
      const area = bounds();
      place(drag.cx + dx - area.left, drag.cy + dy - area.top, false);
    });
    wrapper.addEventListener('lostpointercapture', event => {
      if (drag?.id !== event.pointerId) return;
      drag = null;
      if (!moved) return;
      wrapper.classList.remove('piqo-dragging');
      const rect = wrapper.getBoundingClientRect(), area = bounds();
      place(rect.left + rect.width / 2 - area.left, rect.top + rect.height / 2 - area.top, true);
      const dx = rect.left - wrapper.getBoundingClientRect().left;
      if (dx && !reduced.matches) wrapper.animate({translate:[dx + 'px','0px']},{duration:260,easing:'ease-out'});
    });
    grip.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      stop();
      const rect = wrapper.getBoundingClientRect(), area = bounds();
      const x = event.key === 'ArrowLeft' ? 0 : event.key === 'ArrowRight' ? area.width : rect.left - area.left;
      const dy = event.key === 'ArrowUp' ? -24 : event.key === 'ArrowDown' ? 24 : 0;
      place(x,rect.top + rect.height / 2 - area.top + dy,true);
    });
    wrapper.querySelector('#piqo-close').addEventListener('click', event => {
      event.stopPropagation();
      stop();
      if (scene) wrapper.style.display = 'none';
      else {
        dismissed = true;
        wrapper.remove();
      }
    });
    button.addEventListener('click', event => {
      if (!moved || event.detail === 0) openWidget();
    });
    if (scene) return play;
    if (!played && !reduced.matches) {
      played = true;
      play();
    }
  }

  return {navigate, mount};
})();
