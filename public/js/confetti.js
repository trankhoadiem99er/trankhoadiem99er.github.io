/*!
 * Pháo giấy (confetti) khi mua thành công: tung 2 đợt, phủ khắp màn hình.
 * Tự vẽ bằng <canvas> nên không cần thư viện ngoài, không cần file ảnh.
 *
 *   TkdConfetti.fire();
 *
 * - Không chặn thao tác (pointer-events: none), tự dọn sau khi xong.
 * - Máy bật "Giảm chuyển động" thì không chạy hiệu ứng.
 */
(function () {
    'use strict';

    if (window.TkdConfetti) return;

    var COLORS = ['#FF5D73', '#FF9F1C', '#FFD23F', '#2EC4B6', '#3FA7FF', '#7B6CFF', '#C77DFF', '#FF7EB6', '#4ADE80'];
    var GRAVITY = 620;      // px/s²
    var DRAG = 2.3;         // lực cản không khí (1/s)
    var MAX_RUN_MS = 9000;  // chặn cứng, phòng khi tab bị treo

    function reducedMotion() {
        try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
    }

    function rand(a, b) { return a + Math.random() * (b - a); }

    function fire(options) {
        options = options || {};
        if (reducedMotion() && !options.force) return;
        if (!document.body) return;

        var canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        canvas.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:100000';
        document.body.appendChild(canvas);
        var ctx = canvas.getContext('2d');
        if (!ctx) { canvas.remove(); return; }

        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var W = 0, H = 0;
        function resize() {
            W = window.innerWidth;
            H = window.innerHeight;
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        resize();
        window.addEventListener('resize', resize);

        var small = W < 640;
        var perBurst = small ? 170 : 260;
        var reach = Math.min(Math.max(W, 360), 1000); // tầm bắn theo cỡ màn hình
        var pieces = [];

        // Một đợt bắn: nổ tỏa ra từ (cx, cy), rồi rơi xuống
        function burst(cx, cy, count) {
            for (var i = 0; i < count; i++) {
                var angle = Math.random() * Math.PI * 2;
                var speed = rand(0.3, 1) * reach * 2.5;
                var shape = Math.random();
                pieces.push({
                    x: cx + rand(-14, 14),
                    y: cy + rand(-14, 14),
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - reach * 0.55,   // hất nhẹ lên trên trước khi rơi
                    w: rand(8, 14),
                    h: rand(5, 8),
                    r: rand(3, 6),
                    shape: shape < 0.55 ? 'rect' : (shape < 0.8 ? 'circle' : 'ellipse'),
                    color: COLORS[(Math.random() * COLORS.length) | 0],
                    rot: rand(0, Math.PI * 2),
                    spin: rand(-9, 9),
                    tilt: rand(0, Math.PI * 2),     // lật 3D giả
                    tiltSpeed: rand(5, 11),
                    sway: rand(0, Math.PI * 2),
                    swaySpeed: rand(2, 5),
                    swayAmp: rand(12, 38),
                    age: 0,
                    life: rand(3.4, 5.4)
                });
            }
        }

        var t0 = performance.now();
        var last = t0;
        var fired2 = false;

        // Đợt 1: nổ giữa màn hình
        burst(W * 0.5, H * 0.42, perBurst);

        function frame(now) {
            var elapsed = now - t0;
            var dt = Math.min((now - last) / 1000, 0.05);
            last = now;

            // Đợt 2: ~0,7 giây sau, tung từ hai bên
            if (!fired2 && elapsed >= 700) {
                fired2 = true;
                burst(W * 0.22, H * 0.55, Math.round(perBurst / 2));
                burst(W * 0.78, H * 0.55, Math.round(perBurst / 2));
            }

            ctx.clearRect(0, 0, W, H);
            var drag = Math.exp(-DRAG * dt);
            var alive = [];
            for (var i = 0; i < pieces.length; i++) {
                var p = pieces[i];
                p.age += dt;
                if (p.age >= p.life || p.y > H + 40) continue;

                p.vx *= drag;
                p.vy = p.vy * drag + GRAVITY * dt;
                p.x += p.vx * dt + Math.cos(p.sway + p.age * p.swaySpeed) * p.swayAmp * dt;
                p.y += p.vy * dt;
                p.rot += p.spin * dt;
                p.tilt += p.tiltSpeed * dt;

                var left = p.life - p.age;
                ctx.globalAlpha = left < 0.7 ? Math.max(0, left / 0.7) : 1;
                ctx.fillStyle = p.color;
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                if (p.shape === 'rect') {
                    ctx.scale(1, Math.max(0.15, Math.abs(Math.cos(p.tilt))));
                    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                } else if (p.shape === 'circle') {
                    ctx.beginPath();
                    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    ctx.scale(1, Math.max(0.2, Math.abs(Math.cos(p.tilt))));
                    ctx.beginPath();
                    ctx.ellipse(0, 0, p.w / 2, p.h / 2, 0, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
                alive.push(p);
            }
            ctx.globalAlpha = 1;
            pieces = alive;

            if ((pieces.length > 0 || !fired2) && elapsed < MAX_RUN_MS) {
                requestAnimationFrame(frame);
            } else {
                window.removeEventListener('resize', resize);
                canvas.remove();
            }
        }
        requestAnimationFrame(frame);
    }

    window.TkdConfetti = { fire: fire };
})();
