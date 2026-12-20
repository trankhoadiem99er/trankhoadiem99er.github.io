/*!
 * Capybara Sound — âm thanh khi lướt chuột / chạm trượt qua nút và khi bấm nút.
 * Toàn bộ âm thanh được tạo trực tiếp bằng Web Audio API → không cần file mp3,
 * không tốn băng thông, chạy tốt trên shared hosting cPanel.
 *
 *  - Lướt qua nút (chuột) hoặc trượt ngón tay qua nút (điện thoại): tiếng "tík" nhẹ,
 *    lướt liên tục sẽ lên nốt như đàn hạc (thang âm ngũ cung).
 *  - Bấm nút: tiếng "chíp" của capybara (nút chính có tiếng 3 nốt).
 *  - Nút vuông góc ở góc màn hình để bật/tắt âm; lựa chọn được nhớ lại.
 */
(function () {
    'use strict';

    // Chống nạp trùng script (tránh nhân đôi tiếng)
    if (window.CapySound) return;

    var STORE_KEY = 'capy_sound';
    var AudioCtx = window.AudioContext || window.webkitAudioContext;

    var enabled = true;
    try { enabled = window.localStorage.getItem(STORE_KEY) !== 'off'; } catch (e) { /* bỏ qua */ }

    var SELECTOR = [
        'a[href]', 'button', '[role="button"]', 'input[type="submit"]', 'input[type="button"]',
        'input[type="checkbox"]', 'summary', 'select', '[data-pick-frame]', 'label.check-row'
    ].join(',');

    var ctx = null;
    var master = null;
    var unlocked = false;          // đã có thao tác đầu tiên của người dùng (trình duyệt cho phép phát)
    var lastHoverEl = null;
    var lastHoverAt = 0;
    var sweepStep = 0;
    var lastTouchEl = null;
    var lastTouchAt = 0;
    var lastDownEl = null;
    var lastDownAt = 0;
    var lastDownPlayed = false;

    // Thang âm ngũ cung (bán cung so với nốt gốc)
    var SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
    var BASE_HZ = 660;

    function ensure() {
        if (!AudioCtx) return null;
        if (!ctx) {
            try {
                ctx = new AudioCtx();
                master = ctx.createGain();
                master.gain.value = 0.24;
                var lp = ctx.createBiquadFilter();
                lp.type = 'lowpass';
                lp.frequency.value = 5200;
                master.connect(lp);
                lp.connect(ctx.destination);
            } catch (e) {
                ctx = null;
                return null;
            }
        }
        if (ctx.state === 'suspended') {
            try { ctx.resume(); } catch (e) { /* bỏ qua */ }
        }
        return ctx;
    }

    function tone(o) {
        var t = ctx.currentTime + (o.delay || 0);
        var osc = ctx.createOscillator();
        var g = ctx.createGain();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(o.f0, t);
        if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack || 0.006));
        g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
        osc.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(t + o.dur + 0.03);
    }

    function hz(step) {
        return BASE_HZ * Math.pow(2, SCALE[step % SCALE.length] / 12);
    }

    var SOUNDS = {
        // tiếng "tík" khi lướt qua nút
        hover: function (step) {
            var f = hz(step || 0) * (1 + (Math.random() - 0.5) * 0.02);
            tone({ type: 'triangle', f0: f, f1: f * 1.08, dur: 0.07, gain: 0.5 });
        },
        // tiếng chíp capybara khi bấm nút thường
        click: function () {
            var k = 1 + (Math.random() - 0.5) * 0.05;
            tone({ type: 'sine', f0: 200 * k, f1: 110, dur: 0.1, gain: 0.9 });
            tone({ type: 'sine', f0: 640 * k, f1: 1000 * k, dur: 0.09, gain: 0.7 });
            tone({ type: 'sine', f0: 1000 * k, f1: 780 * k, dur: 0.08, gain: 0.5, delay: 0.075 });
        },
        // nút chính / nút xác nhận: 3 nốt đi lên
        confirm: function () {
            tone({ type: 'sine', f0: 190, f1: 110, dur: 0.1, gain: 0.9 });
            tone({ type: 'triangle', f0: 520, f1: 540, dur: 0.1, gain: 0.6 });
            tone({ type: 'triangle', f0: 700, f1: 730, dur: 0.1, gain: 0.6, delay: 0.07 });
            tone({ type: 'triangle', f0: 940, f1: 990, dur: 0.16, gain: 0.6, delay: 0.14 });
        },
        // nút đóng / quay lại: tiếng trầm, ngắn
        soft: function () {
            tone({ type: 'sine', f0: 420, f1: 280, dur: 0.11, gain: 0.8 });
            tone({ type: 'sine', f0: 170, f1: 100, dur: 0.1, gain: 0.7 });
        }
    };

    function play(name, arg) {
        if (!enabled || !unlocked) return false;
        if (!ensure() || ctx.state !== 'running') return false;
        try { SOUNDS[name](arg); } catch (e) { return false; }
        return true;
    }

    function interactive(node) {
        if (!node || !node.closest) return null;
        var el = node.closest(SELECTOR);
        if (!el) return null;
        if (el.hasAttribute('data-no-sound')) return null;
        if (el.disabled || el.getAttribute('aria-disabled') === 'true') return null;
        return el;
    }

    function clickKind(el) {
        if (el.matches('.btn-primary, .btn-dark, [type="submit"]')) return 'confirm';
        if (el.matches('.ud-close, .menu-toggle, [data-close]')) return 'soft';
        return 'click';
    }

    function unlock() {
        if (unlocked) return;
        unlocked = true;
        ensure();
    }

    function sweep() {
        var now = Date.now();
        // lướt liên tục (< 450ms giữa 2 nút) → lên nốt, nghỉ lâu thì về nốt đầu
        sweepStep = (now - lastHoverAt < 450) ? sweepStep + 1 : 0;
        lastHoverAt = now;
        return sweepStep;
    }

    // ---- Lướt chuột qua nút ----
    document.addEventListener('pointerover', function (e) {
        if (e.pointerType === 'touch') return;
        var el = interactive(e.target);
        if (!el) { lastHoverEl = null; return; }
        if (el === lastHoverEl) return;
        lastHoverEl = el;
        if (Date.now() - lastHoverAt < 45) return;
        play('hover', sweep());
    }, true);

    // ---- Trượt ngón tay qua nút (điện thoại) ----
    document.addEventListener('touchmove', function (e) {
        var t = e.touches && e.touches[0];
        if (!t) return;
        var now = Date.now();
        if (now - lastTouchAt < 60) return;
        var el = interactive(document.elementFromPoint(t.clientX, t.clientY));
        if (!el) { lastTouchEl = null; return; }
        if (el === lastTouchEl) return;
        lastTouchEl = el;
        lastTouchAt = now;
        play('hover', sweep());
    }, { passive: true });

    document.addEventListener('touchend', function () { lastTouchEl = null; unlock(); }, { passive: true });

    // ---- Bấm nút ----
    document.addEventListener('pointerdown', function (e) {
        unlock();
        if (e.button !== undefined && e.button !== 0) return;
        var el = interactive(e.target);
        if (!el) return;
        lastDownEl = el;
        lastDownAt = Date.now();
        lastDownPlayed = play(clickKind(el));
    }, true);

    // click: bổ sung cho thao tác bằng bàn phím và lần chạm đầu tiên trên iOS
    document.addEventListener('click', function (e) {
        unlock();
        var el = interactive(e.target);
        if (!el) return;
        if (el === lastDownEl && lastDownPlayed && Date.now() - lastDownAt < 1500) return;
        play(clickKind(el));
    }, true);

    document.addEventListener('keydown', function () { unlock(); }, true);

    // ---- Nút bật/tắt âm thanh ----
    var ICON_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.3 5.7a9 9 0 0 1 0 12.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/></svg>';
    var ICON_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/></svg>';

    function mountToggle() {
        if (document.querySelector('.capy-sound-toggle')) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'capy-sound-toggle' + (document.querySelector('.admin-shell') ? ' capy-sound-toggle--right' : '');
        b.setAttribute('data-no-sound', '1');
        function paint() {
            b.setAttribute('aria-pressed', enabled ? 'true' : 'false');
            b.setAttribute('aria-label', enabled ? 'Tắt âm thanh' : 'Bật âm thanh');
            b.title = enabled ? 'Âm thanh: Bật (bấm để tắt)' : 'Âm thanh: Tắt (bấm để bật)';
            b.innerHTML = enabled ? ICON_ON : ICON_OFF;
        }
        paint();
        b.addEventListener('click', function () {
            enabled = !enabled;
            try { window.localStorage.setItem(STORE_KEY, enabled ? 'on' : 'off'); } catch (e) { /* bỏ qua */ }
            paint();
            unlock();
            if (enabled) play('confirm');
        });
        document.body.appendChild(b);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountToggle);
    } else {
        mountToggle();
    }

    window.CapySound = {
        play: function (name) { return play(SOUNDS[name] ? name : 'click'); },
        isEnabled: function () { return enabled; },
        setEnabled: function (v) { enabled = !!v; }
    };
})();
