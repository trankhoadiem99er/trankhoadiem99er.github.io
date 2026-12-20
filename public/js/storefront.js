(function () {
    'use strict';

    const BASE = window.__CTV_BASE__ || '';
    function apiUrl(path) {
        return BASE + path;
    }

    function fmtVnd(n) {
        return Number(n || 0).toLocaleString('vi-VN') + 'đ';
    }

    async function copyText(text, btn) {
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
        }
        if (btn) {
            const old = btn.textContent;
            btn.textContent = 'Đã chép ✓';
            setTimeout(() => { btn.textContent = old; }, 1400);
        }
    }
    window.ctvCopyText = copyText;

    // =========================================================================
    // 1. Logo Switcher Demo (trang chủ)
    // =========================================================================
    document.querySelectorAll('[data-logo-btn]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const file = btn.getAttribute('data-logo-btn');
            const name = btn.getAttribute('data-logo-name') || file;
            const big = document.getElementById('logoPreviewBig');
            const nm = document.getElementById('logoPreviewName');
            document.querySelectorAll('[data-logo-btn]').forEach((b) => b.classList.remove('on'));
            btn.classList.add('on');
            const src = btn.querySelector('img')?.src;
            if (src && big) {
                big.src = src;
                big.style.transform = 'scale(0.86)';
                setTimeout(() => { big.style.transform = 'scale(1)'; }, 160);
            }
            if (nm) nm.textContent = name.replace(/_/g, ' ');
        });
    });

    // =========================================================================
    // 2. Modal Mua Locket Gold / Nạp Filter AI
    // =========================================================================
    const upgradeModal = document.getElementById('upgradeModal');
    let selectedPkg = null;
    let lookedUpProfile = null;
    let lookedUpQuota = null;
    let memberSinceMode = 'classic';
    let currentOrder = null;
    let appliedCoupon = null;
    let countdownTimer = null;
    let pollTimer = null;

    function stopTimers() {
        if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    }

    // ---- Mã giảm giá -------------------------------------------------------
    function renderPkgPrice() {
        const el = document.getElementById('udPkgPrice');
        if (!el || !selectedPkg) return;
        el.textContent = '';
        if (appliedCoupon) {
            const old = document.createElement('s');
            old.textContent = fmtVnd(appliedCoupon.original);
            old.style.cssText = 'font-size:13px;opacity:.6;margin-right:8px;font-weight:700';
            el.appendChild(old);
            el.appendChild(document.createTextNode(fmtVnd(appliedCoupon.final)));
        } else {
            el.textContent = Number(selectedPkg.price) <= 0 ? 'Miễn phí' : fmtVnd(selectedPkg.price);
        }
    }

    function showCouponMsg(text, isError) {
        const el = document.getElementById('udCouponMsg');
        if (!el) return;
        if (!text) { el.style.display = 'none'; el.textContent = ''; return; }
        el.className = 'ud-alert ' + (isError ? 'ud-alert-err' : 'ud-alert-ok');
        el.textContent = text;
        el.style.display = 'block';
    }

    function clearCoupon(keepMessage) {
        appliedCoupon = null;
        const input = document.getElementById('udCouponInput');
        const btn = document.getElementById('udCouponBtn');
        if (input) { input.readOnly = false; if (!keepMessage) input.value = ''; }
        if (btn) { btn.textContent = 'Áp dụng'; btn.dataset.mode = 'apply'; btn.disabled = false; }
        if (!keepMessage) showCouponMsg('', false);
        renderPkgPrice();
    }

    async function applyCoupon() {
        const input = document.getElementById('udCouponInput');
        const btn = document.getElementById('udCouponBtn');
        if (!input || !btn || !selectedPkg) return;

        if (btn.dataset.mode === 'remove') {
            clearCoupon(false);
            return;
        }

        const code = (input.value || '').trim();
        if (!code) {
            showCouponMsg('Vui lòng nhập mã giảm giá.', true);
            return;
        }

        btn.disabled = true;
        btn.textContent = 'Đang kiểm tra...';
        try {
            const res = await fetch(apiUrl('/api/coupons/validate'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code,
                    package_id: selectedPkg.id,
                    username: lookedUpProfile ? lookedUpProfile.username : '',
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                clearCoupon(true);
                showCouponMsg(data.error || 'Mã giảm giá không hợp lệ.', true);
                return;
            }
            appliedCoupon = {
                code: data.coupon.code,
                original: Number(data.original),
                discount: Number(data.discount),
                final: Number(data.final),
            };
            input.value = appliedCoupon.code;
            input.readOnly = true;
            btn.textContent = 'Bỏ mã';
            btn.dataset.mode = 'remove';
            showCouponMsg('Đã áp dụng mã ' + appliedCoupon.code + ' (' + data.coupon.label + '): giảm ' + fmtVnd(appliedCoupon.discount) + ', còn ' + fmtVnd(appliedCoupon.final) + '.', false);
            renderPkgPrice();
        } catch {
            clearCoupon(true);
            showCouponMsg('Lỗi kết nối máy chủ. Vui lòng thử lại.', true);
        } finally {
            btn.disabled = false;
            if (!appliedCoupon) { btn.textContent = 'Áp dụng'; btn.dataset.mode = 'apply'; }
        }
    }

    document.getElementById('udCouponBtn')?.addEventListener('click', applyCoupon);
    document.getElementById('udCouponInput')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); applyCoupon(); }
    });

    function openUpgradeModal(pkg) {
        if (!upgradeModal) return;
        stopTimers();
        selectedPkg = pkg;
        lookedUpProfile = null;
        lookedUpQuota = null;
        currentOrder = null;
        memberSinceMode = 'classic';
        clearCoupon(false);

        const isAi = pkg.type === 'ai';
        document.getElementById('udKicker').textContent = isAi ? 'Nạp lượt Filter AI' : 'Nâng cấp Locket Gold';
        document.getElementById('udTitle').textContent = 'Dán link hoặc username Locket';
        document.getElementById('udPkgName').textContent = pkg.name;
        renderPkgPrice();

        document.getElementById('udStep1').style.display = 'block';
        document.getElementById('udStep2').style.display = 'none';
        document.getElementById('udStep3').style.display = 'none';
        document.getElementById('udProfileCard').style.display = 'none';
        document.getElementById('udMemberWrap').style.display = 'none';
        document.getElementById('udConfirmBtn').style.display = 'none';
        document.getElementById('udCouponWrap').style.display = 'none';
        document.getElementById('udErr').style.display = 'none';
        document.getElementById('udUsernameInput').value = '';

        upgradeModal.classList.add('open');
        setTimeout(() => document.getElementById('udUsernameInput')?.focus(), 80);
    }

    function closeUpgradeModal() {
        stopTimers();
        upgradeModal?.classList.remove('open');
    }

    document.querySelectorAll('[data-select-pkg]').forEach((btn) => {
        btn.addEventListener('click', () => {
            try {
                const pkg = JSON.parse(btn.getAttribute('data-select-pkg'));
                openUpgradeModal(pkg);
            } catch (e) {
                console.error(e);
            }
        });
    });

    document.getElementById('udCloseBtn')?.addEventListener('click', closeUpgradeModal);
    upgradeModal?.addEventListener('click', (e) => {
        if (e.target === upgradeModal) closeUpgradeModal();
    });

    // Member Since buttons
    document.querySelectorAll('[data-ms-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
            memberSinceMode = btn.getAttribute('data-ms-mode') || 'classic';
            document.querySelectorAll('[data-ms-mode]').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            const customInp = document.getElementById('udCustomDate');
            if (customInp) customInp.style.display = memberSinceMode === 'custom' ? 'block' : 'none';
        });
    });

    function showUdError(msg) {
        const el = document.getElementById('udErr');
        if (!el) return;
        el.textContent = msg;
        el.style.display = 'block';
    }

    // Step 1: Lookup Locket
    document.getElementById('udLookupForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('udUsernameInput');
        const btn = document.getElementById('udLookupBtn');
        const errEl = document.getElementById('udErr');
        const username = (input?.value || '').trim();
        if (!username) return;

        errEl.style.display = 'none';
        clearCoupon(false);
        document.getElementById('udCouponWrap').style.display = 'none';
        btn.disabled = true;
        btn.textContent = 'Đang tìm...';

        try {
            const res = await fetch(apiUrl('/api/lookup'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                showUdError(data.error || 'Không tìm thấy tài khoản Locket này.');
                document.getElementById('udProfileCard').style.display = 'none';
                document.getElementById('udConfirmBtn').style.display = 'none';
                document.getElementById('udCouponWrap').style.display = 'none';
                return;
            }

            lookedUpProfile = data.profile;
            lookedUpQuota = data.quota || {};

            const avatar = document.getElementById('udAvatar');
            avatar.src = lookedUpProfile.avatar || (BASE + '/public/assets/img-locket/apple-touch-icon.png');
            document.getElementById('udFullName').textContent = lookedUpProfile.name || lookedUpProfile.username;
            document.getElementById('udHandle').textContent = '@' + lookedUpProfile.username;

            const pills = document.getElementById('udPills');
            pills.innerHTML = '';
            if (lookedUpQuota.hasActiveGold) {
                pills.innerHTML += '<span class="ud-pill gold">✓ Đang có Locket Gold</span>';
                if (lookedUpQuota.aiUnlimited) {
                    pills.innerHTML += '<span class="ud-pill green">Filter AI: Không giới hạn</span>';
                } else if (lookedUpQuota.aiRemaining !== null && lookedUpQuota.aiRemaining !== undefined) {
                    pills.innerHTML += '<span class="ud-pill">Còn ' + lookedUpQuota.aiRemaining + ' lượt AI</span>';
                }
            } else {
                pills.innerHTML += '<span class="ud-pill">Chưa có Locket Gold</span>';
            }

            document.getElementById('udProfileCard').style.display = 'flex';
            const isAi = selectedPkg && selectedPkg.type === 'ai';
            document.getElementById('udMemberWrap').style.display = isAi ? 'none' : 'block';

            const confirmBtn = document.getElementById('udConfirmBtn');
            document.getElementById('udCouponWrap').style.display = 'none';
            if (isAi && !lookedUpQuota.hasActiveGold) {
                showUdError('Tài khoản này chưa có Locket Gold đang hoạt động. Vui lòng mua Locket Gold trước khi nạp lượt Filter AI.');
                confirmBtn.style.display = 'none';
            } else if (isAi && lookedUpQuota.aiUnlimited) {
                showUdError('Tài khoản này đã mở khóa Filter AI không giới hạn rồi!');
                confirmBtn.style.display = 'none';
            } else {
                confirmBtn.style.display = 'inline-flex';
                document.getElementById('udCouponWrap').style.display = Number(selectedPkg.price) > 0 ? 'block' : 'none';
                confirmBtn.textContent = Number(selectedPkg.price) <= 0
                    ? 'Kích hoạt miễn phí ngay'
                    : (isAi ? 'Tiếp tục nạp Filter AI' : 'Tiếp tục thanh toán');
            }
        } catch {
            showUdError('Lỗi kết nối máy chủ. Vui lòng thử lại.');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Kiểm tra';
        }
    });

    // Step 2: Create Order
    document.getElementById('udConfirmBtn')?.addEventListener('click', async () => {
        if (!selectedPkg || !lookedUpProfile) return;
        const btn = document.getElementById('udConfirmBtn');
        const errEl = document.getElementById('udErr');
        errEl.style.display = 'none';
        btn.disabled = true;
        const oldText = btn.textContent;
        btn.textContent = 'Đang tạo đơn...';

        let ms = memberSinceMode;
        if (ms === 'custom') {
            ms = document.getElementById('udCustomDate')?.value || 'classic';
        }

        try {
            const res = await fetch(apiUrl('/api/orders/create'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    package_id: selectedPkg.id,
                    username: lookedUpProfile.username,
                    member_since: ms,
                    coupon_code: appliedCoupon ? appliedCoupon.code : '',
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                if (data.code === 'COUPON_INVALID') {
                    clearCoupon(true);
                    showCouponMsg(data.error || 'Mã giảm giá không còn hợp lệ.', true);
                }
                showUdError(data.error || 'Không thể tạo đơn hàng.');
                return;
            }
            currentOrder = data.order;
            if (currentOrder.isPaid || currentOrder.status === 'COMPLETED') {
                renderOrderSuccess(currentOrder);
            } else {
                renderOrderPayment(currentOrder);
            }
        } catch {
            showUdError('Lỗi kết nối khi tạo đơn hàng.');
        } finally {
            btn.disabled = false;
            btn.textContent = oldText;
        }
    });

    function renderOrderPayment(order) {
        document.getElementById('udTitle').textContent = 'Quét mã QR thanh toán';
        document.getElementById('udStep1').style.display = 'none';
        document.getElementById('udStep2').style.display = 'block';
        document.getElementById('udStep3').style.display = 'none';

        document.getElementById('udQrImg').src = order.qrUrl;
        document.getElementById('udBankName').textContent = order.bankName;
        document.getElementById('udBankAcc').textContent = order.accountNumber;
        document.getElementById('udBankOwner').textContent = order.accountName || '—';
        document.getElementById('udPayAmount').textContent = fmtVnd(order.amount);
        const couponNote = document.getElementById('udCouponNote');
        if (couponNote) {
            if (order.couponCode && Number(order.discountAmount) > 0) {
                couponNote.textContent = 'Đã áp dụng mã ' + order.couponCode + ': giảm ' + fmtVnd(order.discountAmount) + ' (giá gốc ' + fmtVnd(order.originalAmount) + ').';
                couponNote.style.display = 'block';
            } else {
                couponNote.style.display = 'none';
            }
        }
        document.getElementById('udTransferContent').textContent = order.transferContent;

        document.getElementById('udCopyAccBtn').onclick = function () { copyText(order.accountNumber, this); };
        document.getElementById('udCopyContentBtn').onclick = function () { copyText(order.transferContent, this); };
        document.getElementById('udCopyAmountBtn').onclick = function () { copyText(String(order.amount), this); };

        // Countdown
        stopTimers();
        const expiresMs = new Date(order.expiresAt).getTime();
        function tick() {
            const sec = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
            const m = String(Math.floor(sec / 60)).padStart(2, '0');
            const s = String(sec % 60).padStart(2, '0');
            const el = document.getElementById('udTimer');
            if (el) {
                el.textContent = sec > 0
                    ? `Mã QR hết hạn sau ${m}:${s}`
                    : 'Mã QR đã hết thời gian chờ (nếu bạn đã chuyển khoản, hệ thống vẫn đang kiểm tra...)';
            }
        }
        tick();
        countdownTimer = setInterval(tick, 1000);

        // Polling 3s
        pollTimer = setInterval(async () => {
            try {
                const r = await fetch(apiUrl('/api/orders/status?code=' + encodeURIComponent(order.orderCode)));
                const d = await r.json();
                if (r.ok && d.success && d.order) {
                    if (d.order.status === 'COMPLETED' || d.order.isPaid) {
                        stopTimers();
                        renderOrderSuccess(d.order);
                    } else if (d.order.status === 'PAID_FAILED' && d.order.errorMessage) {
                        const warn = document.getElementById('udPayWarn');
                        if (warn) {
                            warn.textContent = d.order.errorMessage;
                            warn.style.display = 'block';
                        }
                    } else if (d.order.status === 'PARTIAL_PAYMENT') {
                        const warn = document.getElementById('udPayWarn');
                        if (warn) {
                            const missing = Math.max(0, d.order.amount - d.order.paidAmount);
                            warn.textContent = `Hệ thống đã nhận ${fmtVnd(d.order.paidAmount)}. Vui lòng chuyển bổ sung ${fmtVnd(missing)} cùng nội dung ${d.order.transferContent}.`;
                            warn.style.display = 'block';
                        }
                    }
                }
            } catch { /* ignore transient */ }
        }, 3000);
    }

    // Mua thành công: bắn pháo giấy 2 đợt (mỗi đơn chỉ 1 lần)
    let celebratedOrder = '';
    function celebrate(order) {
        const key = String((order && order.orderCode) || 'order');
        if (celebratedOrder === key) return;
        celebratedOrder = key;
        try { if (window.TkdConfetti) window.TkdConfetti.fire(); } catch { /* không để hiệu ứng làm hỏng màn thành công */ }
    }

    function renderOrderSuccess(order) {
        stopTimers();
        document.getElementById('udTitle').textContent = 'Kích hoạt thành công!';
        document.getElementById('udStep1').style.display = 'none';
        document.getElementById('udStep2').style.display = 'none';
        document.getElementById('udStep3').style.display = 'block';

        const isAi = order.orderType === 'ai';
        const desc = document.getElementById('udDoneDesc');
        const installWrap = document.getElementById('udInstallWrap');
        const aiWrap = document.getElementById('udAiDoneWrap');

        if (isAi) {
            desc.textContent = `Đã nạp thành công gói ${order.packageName} cho tài khoản @${order.locketUsername}!`;
            installWrap.style.display = 'none';
            aiWrap.style.display = 'block';
            document.getElementById('udAiQuotaText').textContent = order.aiUnlimited
                ? 'Không giới hạn (VIP AI Unlimited)'
                : (order.aiQuotaAfter !== null ? `${order.aiQuotaAfter} lượt Filter AI` : 'Đã cộng dồn thành công');
        } else {
            desc.textContent = `Tài khoản @${order.locketUsername} đã lên Locket Gold (${order.packageName}).`;
            aiWrap.style.display = 'none';
            installWrap.style.display = 'block';
            const linkBtn = document.getElementById('udInstallBtn');
            const copyLinkBtn = document.getElementById('udCopyLinkBtn');
            linkBtn.href = order.installUrl || '#';
            copyLinkBtn.onclick = function () { copyText(order.installUrl || '', this); };
        }
        celebrate(order);
    }

    // =========================================================================
    // 3. Modal Cài lại DNS / Tra cứu hồ sơ
    // =========================================================================
    const reinstallModal = document.getElementById('reinstallModal');
    function openReinstallModal() {
        if (!reinstallModal) return;
        document.getElementById('riResult').innerHTML = '';
        document.getElementById('riInput').value = '';
        reinstallModal.classList.add('open');
        setTimeout(() => document.getElementById('riInput')?.focus(), 80);
    }
    document.querySelectorAll('[data-open-reinstall]').forEach((btn) => {
        btn.addEventListener('click', openReinstallModal);
    });
    document.getElementById('riCloseBtn')?.addEventListener('click', () => reinstallModal?.classList.remove('open'));
    reinstallModal?.addEventListener('click', (e) => {
        if (e.target === reinstallModal) reinstallModal.classList.remove('open');
    });

    function escHtml(v) {
        return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    const escAttr = escHtml;

    document.getElementById('riForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('riInput');
        const btn = document.getElementById('riSubmitBtn');
        const resBox = document.getElementById('riResult');
        const username = (input?.value || '').trim();
        if (!username) return;

        btn.disabled = true;
        btn.textContent = 'Đang tìm...';
        resBox.innerHTML = '';

        try {
            const res = await fetch(apiUrl('/api/reinstall'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                resBox.innerHTML = `<div class="ud-alert ud-alert-err">${data.error || 'Không tra cứu được.'}</div>`;
                return;
            }
            const info = data.data;
            if (!info.found) {
                resBox.innerHTML = `<div class="ud-alert ud-alert-warn">${escHtml(info.message || 'Chưa tìm thấy hồ sơ cho tài khoản này.')}</div>`;
                return;
            }
            const aiText = info.aiUnlimited
                ? 'Không giới hạn'
                : (info.aiQuota !== null ? `${Math.max(0, info.aiQuota - (info.aiUsed || 0))} / ${info.aiQuota} lượt` : 'Theo gói');
            const supportHref = document.querySelector('.sp-item')?.getAttribute('href') || document.querySelector('.zalo-fab')?.getAttribute('href') || '';
            const installBlock = info.installUrl ? `
                <div style="margin-top:12px;display:grid;gap:8px">
                    <a href="${escAttr(info.installUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-block">Cài đặt hồ sơ DNS ngay (Safari)</a>
                    <button type="button" class="btn btn-cream btn-block" data-copy-install="${escAttr(info.installUrl)}">Sao chép link cài đặt</button>
                </div>` : '';
            const supportBlock = info.needSupport ? `
                <div class="ud-alert ud-alert-warn" style="margin-top:12px">${escHtml(info.message || 'Vui lòng nhắn hỗ trợ để được gửi lại link cài đặt.')}</div>
                ${supportHref ? `<a href="${escAttr(supportHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-block" style="margin-top:10px">Nhắn hỗ trợ nhận lại link</a>` : ''}` : '';
            resBox.innerHTML = `
                <div class="ud-alert ud-alert-ok" style="margin-top:14px">
                    <div style="font-size:16px;font-weight:900;margin-bottom:4px">@${escHtml(info.username)} · ${escHtml(info.packageName)}</div>
                    <div style="font-size:13px">Trạng thái: <strong>${info.active ? 'Đang hoạt động' : 'Tạm tắt / Hết hạn'}</strong></div>
                    <div style="font-size:13px">Hạn dùng: <strong>${escHtml(info.expiresAt || '—')}</strong> · Filter AI: <strong>${escHtml(aiText)}</strong></div>
                    ${installBlock}
                </div>
                ${supportBlock}
            `;
            resBox.querySelectorAll('[data-copy-install]').forEach((b) => {
                b.addEventListener('click', () => window.ctvCopyText(b.getAttribute('data-copy-install') || '', b));
            });
        } catch {
            resBox.innerHTML = '<div class="ud-alert ud-alert-err">Lỗi kết nối máy chủ.</div>';
        } finally {
            btn.disabled = false;
            btn.textContent = 'Tìm hồ sơ';
        }
    });

    // 4. Trang Tùy biến Locket (Khung Widget · Caption · Photobooth): xem public/js/customize.js
})();
