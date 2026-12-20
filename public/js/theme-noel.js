/* Giao diện Noel: tuyết rơi (canvas) + nút bật/tắt + xe tuần lộc ông già Noel bay ngang. */
(function () {
    'use strict';
    var cfg = window.__NOEL__ || {};
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var KEY = 'tkd_noel_snow';

    function stored() {
        try { return localStorage.getItem(KEY); } catch (e) { return null; }
    }
    function store(v) {
        try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* bỏ qua */ }
    }

    /* ---------------- Tuyết rơi ---------------- */
    var canvas = document.getElementById('noelSnow');
    var btn = document.getElementById('noelSnowBtn');
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    var flakes = [];
    var W = 0, H = 0, dpr = 1, raf = 0, running = false, last = 0;

    function resize() {
        if (!canvas) return;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth;
        H = window.innerHeight;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var want = Math.min(150, Math.round(W * H / 9000));
        while (flakes.length < want) flakes.push(makeFlake(true));
        if (flakes.length > want) flakes.length = want;
    }

    function makeFlake(anywhere) {
        var r = Math.random() * 2.6 + 0.8;
        return {
            x: Math.random() * W,
            y: anywhere ? Math.random() * H : -10,
            r: r,
            vy: 0.35 + r * 0.32 + Math.random() * 0.3,
            sway: Math.random() * Math.PI * 2,
            swaySpd: 0.008 + Math.random() * 0.018,
            a: 0.55 + Math.random() * 0.45
        };
    }

    function frame(t) {
        if (!running) return;
        var dt = last ? Math.min((t - last) / 16.67, 3) : 1;
        last = t;
        ctx.clearRect(0, 0, W, H);
        for (var i = 0; i < flakes.length; i++) {
            var f = flakes[i];
            f.sway += f.swaySpd * dt;
            f.y += f.vy * dt;
            f.x += Math.sin(f.sway) * 0.45 * dt;
            if (f.y - f.r > H) { flakes[i] = makeFlake(false); continue; }
            if (f.x < -6) f.x = W + 6; else if (f.x > W + 6) f.x = -6;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,255,255,' + f.a + ')';
            ctx.shadowColor = 'rgba(70,100,140,.7)';
            ctx.shadowBlur = 3;
            ctx.fill();
        }
        raf = requestAnimationFrame(frame);
    }

    function setSnow(on) {
        if (!canvas || !ctx) return;
        running = on;
        canvas.classList.toggle('is-on', on);
        if (btn) {
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            btn.classList.toggle('is-on', on);
            var b = btn.querySelector('b');
            if (b) b.textContent = on ? 'Bật' : 'Tắt';
        }
        cancelAnimationFrame(raf);
        if (on) {
            resize();
            last = 0;
            raf = requestAnimationFrame(frame);
        } else {
            ctx.clearRect(0, 0, W, H);
        }
    }

    if (canvas && ctx) {
        var s = stored();
        var startOn = s === null ? (!!cfg.snow && !reduce) : s === '1';
        window.addEventListener('resize', function () { if (running) resize(); });
        document.addEventListener('visibilitychange', function () {
            if (document.hidden) { cancelAnimationFrame(raf); }
            else if (running) { last = 0; raf = requestAnimationFrame(frame); }
        });
        if (btn) {
            btn.addEventListener('click', function () {
                var next = !running;
                store(next);
                setSnow(next);
            });
        }
        setSnow(startOn);
    } else if (btn) {
        btn.hidden = true;
    }

    /* ---------------- Xe tuần lộc ---------------- */
    var sleigh = document.getElementById('noelSleigh');
    if (sleigh && !reduce) {
        var flying = false;
        function fly() {
            if (flying || document.hidden) return;
            flying = true;
            var top = 9 + Math.random() * 22; // vh
            sleigh.style.top = top + 'vh';
            sleigh.classList.remove('is-flying');
            void sleigh.offsetWidth;
            sleigh.classList.add('is-flying');
        }
        sleigh.addEventListener('animationend', function (ev) {
            if (ev.animationName === 'ns-fly') {
                sleigh.classList.remove('is-flying');
                flying = false;
            }
        });
        setTimeout(fly, 2500);
        setInterval(fly, 15000);
    }
})();
