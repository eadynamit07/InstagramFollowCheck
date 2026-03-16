// ===== State =====
let followersData = [];
let followingData = [];
let notFollowingBack = [];
let zipReady = false;

// ===== Helpers =====
const $ = id => document.getElementById(id);
const sections = document.querySelectorAll('.section');

function showSection(id) {
    sections.forEach(s => s.classList.remove('active'));
    const el = $(id);
    if (el) { void el.offsetWidth; el.classList.add('active'); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ===== Navigation =====
$('btn-start').addEventListener('click', () => showSection('section-upload'));
$('btn-back-upload').addEventListener('click', () => showSection('section-hero'));
$('btn-back-results').addEventListener('click', () => showSection('section-upload'));
$('btn-new-check').addEventListener('click', () => {
    resetAll();
    showSection('section-hero');
});

// ===== Tutorial =====
$('tutorial-toggle').addEventListener('click', () => {
    $('tutorial-toggle').classList.toggle('open');
});

// ===== Upload Zone =====
const uploadZone = $('upload-zone');
const fileInput = $('file-input');

uploadZone.addEventListener('click', () => {
    if (!uploadZone.classList.contains('uploaded')) fileInput.click();
});
uploadZone.addEventListener('dblclick', () => fileInput.click());

uploadZone.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
uploadZone.addEventListener('drop', e => {
    e.preventDefault();
    uploadZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) processZip(file);
});
fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) processZip(fileInput.files[0]);
});

// ===== Process ZIP =====
async function processZip(file) {
    hideError();
    $('upload-content').style.display = 'none';
    $('upload-success').style.display = 'none';
    $('upload-loading').style.display = 'flex';

    try {
        const zip = await JSZip.loadAsync(file);
        let followersFiles = [];
        let followingFiles = [];

        let hasHtml = false;

        // Search for followers and following JSON files in the ZIP
        zip.forEach((path, entry) => {
            if (entry.dir) return;

            // Extrahieren des Dateinamens (Unterstützung für / und \ Pfadtrenner)
            const filename = path.split(/[/\\]/).pop().toLowerCase();

            // Match followers files (e.g., followers_1.json)
            if (filename.startsWith('follower') && filename.endsWith('.json')) {
                followersFiles.push(entry);
            }
            // Match following file (e.g., following.json, abonniert.json)
            if ((filename.startsWith('following') || filename.startsWith('abonniert') || filename.includes('following')) && filename.endsWith('.json')) {
                // Ignore specific non-user files
                const ignoreList = ['hashtag', 'business', 'shop', 'request', 'recently_unfollowed', 'close_friends'];
                if (!ignoreList.some(term => filename.includes(term))) {
                    followingFiles.push(entry);
                }
            }
            // Check if user accidentally exported HTML
            if ((filename.startsWith('follower') || filename.startsWith('following')) && filename.endsWith('.html')) {
                hasHtml = true;
            }
        });

        if (followersFiles.length === 0 || followingFiles.length === 0) {
            if (hasHtml) throw new Error('HTML_FORMAT');
            throw new Error('MISSING_FILES');
        }

        // Parse all followers files
        followersData = [];
        for (const entry of followersFiles) {
            const text = await entry.async('string');
            const json = JSON.parse(text);
            followersData = followersData.concat(extractUsernames(json));
        }

        // Parse all following files
        followingData = [];
        for (const entry of followingFiles) {
            const text = await entry.async('string');
            const json = JSON.parse(text);
            followingData = followingData.concat(extractUsernames(json));
        }

        // Deduplicate
        followersData = [...new Set(followersData)];
        followingData = [...new Set(followingData)];

        if (followersData.length === 0 && followingData.length === 0) {
            throw new Error('NO_DATA');
        }

        // Show success
        zipReady = true;
        $('upload-loading').style.display = 'none';
        $('upload-success').style.display = 'flex';
        $('upload-filename').textContent = file.name;
        
        let countText = `${followersData.length} Follower · ${followingData.length} Following gefunden`;
        if (followersData.length > 0 && followingData.length === 0) {
            countText += ' (Warnung: Keine Following-Daten gefunden)';
        }
        $('upload-count').textContent = countText;
        uploadZone.classList.add('uploaded');
        $('btn-analyze').disabled = false;

    } catch (err) {
        console.error(err);
        $('upload-loading').style.display = 'none';
        $('upload-content').style.display = 'block';

        if (err.message === 'HTML_FORMAT') {
            showError('Falsches Format: Du hast "HTML" heruntergeladen. Bitte fordere die Daten bei Instagram nochmal im Format "JSON" an (siehe Anleitung Schritt 6).');
        } else if (err.message === 'MISSING_FILES') {
            showError('Die ZIP-Datei enthält keine Follower- oder Following-Daten. Bitte lade die richtige Instagram-Daten-ZIP hoch.');
        } else if (err.message === 'NO_DATA') {
            showError('Keine Benutzernamen in den Dateien gefunden. Bitte überprüfe die hochgeladene ZIP-Datei.');
        } else {
            showError('Fehler beim Lesen der ZIP-Datei. Bitte stelle sicher, dass es eine gültige ZIP-Datei ist.');
        }
    }
}

// ===== Extract usernames from Instagram JSON =====
function extractUsernames(json) {
    const names = new Set();

    function walk(data, parentKey = '') {
        if (data === null || data === undefined) return;

        // 1. Falls es ein Array ist
        if (Array.isArray(data)) {
            data.forEach((item, index) => walk(item, index.toString()));
            return;
        }

        // 2. Falls es ein Objekt ist
        if (typeof data === 'object') {
            // Instagram "string_list_data" Muster
            if (Array.isArray(data.string_list_data)) {
                data.string_list_data.forEach(s => {
                    if (s && typeof s.value === 'string' && s.value) {
                        if (s.href && s.href.includes('/explore/')) return;
                        names.add(s.value.toLowerCase().trim());
                    }
                });
            }

            // Direkte Felder prüfen
            const nameKeys = ['username', 'value', 'title', 'name'];
            for (const k of nameKeys) {
                if (typeof data[k] === 'string' && data[k].length > 0) {
                    const val = data[k].toLowerCase().trim();
                    if (val && !val.includes(' ') && val.length < 40) {
                        // Wenn es title/name ist, brauchen wir oft ein href zur Sicherheit,
                        // aber wir sind jetzt extrem liberal:
                        names.add(val);
                    }
                }
            }

            // Href Parsing
            if (typeof data.href === 'string' && data.href.includes('instagram.com/')) {
                const parts = data.href.split('instagram.com/')[1];
                if (parts) {
                    const user = parts.split(/[/?#]/)[0];
                    if (user && user !== 'explore' && !user.includes(' ')) names.add(user.toLowerCase().trim());
                }
            }

            // Weiter durch alle Keys
            for (const key of Object.keys(data)) {
                walk(data[key], key);
            }
        } 
        // 3. FALLBACK: Falls es direkt ein String ist
        else if (typeof data === 'string') {
            const val = data.toLowerCase().trim();
            // Wenn es wie ein Benutzername aussieht, nehmen wir es einfach auf (Set verhindert Dubletten)
            if (val && !val.includes(' ') && val.length > 1 && val.length < 35) {
                // Ignore-Liste für häufige technische Wörter
                const ignore = ['true', 'false', 'null', 'undefined', 'following', 'followers', 'http', 'https'];
                if (!ignore.includes(val)) {
                    names.add(val);
                }
            }
        }
    }

    try {
        walk(json);
    } catch (e) {
        console.error("Extraction error:", e);
    }
    
    const result = Array.from(names);
    if (result.length === 0) {
        console.log("No users found in JSON. Preview:", JSON.stringify(json).substring(0, 100));
    }
    return result;
}

// ===== Analysis =====
$('btn-analyze').addEventListener('click', () => {
    const followerSet = new Set(followersData);
    notFollowingBack = followingData.filter(u => !followerSet.has(u)).sort();

    $('stat-followers').textContent = followersData.length;
    $('stat-following').textContent = followingData.length;
    $('stat-not-following').textContent = notFollowingBack.length;

    renderResults(notFollowingBack);
    showSection('section-results');
});

// ===== Render Results =====
function renderResults(users) {
    const list = $('results-list');
    list.innerHTML = '';

    if (users.length === 0) {
        list.innerHTML = '<div class="no-results">🎉 Alle folgen dir zurück!</div>';
        return;
    }

    users.forEach((username, i) => {
        const item = document.createElement('div');
        item.className = 'result-item';
        item.style.animationDelay = `${Math.min(i * 25, 800)}ms`;
        const initial = username.charAt(0).toUpperCase();
        item.innerHTML = `
            <div class="result-item-left">
                <span class="result-item-number">${i + 1}</span>
                <div class="result-item-avatar">${initial}</div>
                <span class="result-item-name">@${username}</span>
            </div>
            <a href="https://instagram.com/${username}" target="_blank" rel="noopener" class="result-item-link">
                Profil
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
            </a>`;
        list.appendChild(item);
    });
}

// ===== Search =====
$('search-input').addEventListener('input', e => {
    const q = e.target.value.toLowerCase().trim();
    renderResults(q ? notFollowingBack.filter(u => u.includes(q)) : notFollowingBack);
});

// ===== Copy =====
$('btn-copy-all').addEventListener('click', () => {
    if (!notFollowingBack.length) return;
    const text = notFollowingBack.map(u => '@' + u).join('\n');
    navigator.clipboard.writeText(text).then(() => {
        showToast(`${notFollowingBack.length} Benutzernamen kopiert!`);
    }).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta);
        ta.select(); document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(`${notFollowingBack.length} Benutzernamen kopiert!`);
    });
});

// ===== Helpers =====
function resetAll() {
    followersData = []; followingData = []; notFollowingBack = []; zipReady = false;
    uploadZone.classList.remove('uploaded');
    $('upload-content').style.display = 'block';
    $('upload-success').style.display = 'none';
    $('upload-loading').style.display = 'none';
    fileInput.value = '';
    $('btn-analyze').disabled = true;
    hideError();
    $('search-input').value = '';
}

function showError(msg) { const el = $('upload-error'); el.textContent = msg; el.style.display = 'block'; }
function hideError() { $('upload-error').style.display = 'none'; }

function showToast(msg) {
    const t = $('toast');
    $('toast-text').textContent = msg;
    t.style.display = 'flex'; void t.offsetWidth;
    t.classList.add('show');
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.style.display = 'none', 300); }, 2500);
}
