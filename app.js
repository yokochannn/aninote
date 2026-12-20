

        /**
         * ============================================================
         * 状態管理
         * ============================================================
         */
        let state = {
            animes: [],
            mainTab: 'watching',      // 'watching' | 'archive' | 'add' | 'suggest'
            previousTab: 'archive',
            currentAnimeId: null,
            detailTab: 'episodes',    // 'episodes' | 'summary' | 'yokota'
            activeEpAuthor: '横田',    // 各話感想の現在表示中の著者（基本は横田）
            archiveStatusFilter: 'completed',
            archiveViewMode: 'grid',  // 'grid' | 'ranking' | 'best'
            search: '',
            typeFilter: 'all',
            studioFilter: 'all',
            watchedFilter: 'all',
            selectedTag: 'all',
            groupBy: 'none',
            sort: 'total-desc',
            epScoreFilter: 'all',
            epOrderAsc: true,
            selectedPickerScore: 5,
            selectedEpIsBest: false,
            quickRecordAnimeId: null,
            quickRecordScore: 5,
            quickRecordIsBest: false,
            finalEpSuggestAnimeId: null,
            editingYokotaAnimeId: null,
            pendingConfirmAction: null,
            pendingConfirmCancel: null,
            activeOtherReviewerIdx: 0,
            recommendations: []
        };

        /**
         * ============================================================
         * ユーティリティ & 横田式スコア計算
         * ============================================================
         */
        function escapeHtml(str) {
            if (str === null || str === undefined) return '';
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        function isValidHttpUrl(url) {
            return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
        }

        function getGradient(title) {
            let h = 0;
            for (let i = 0; i < title.length; i++) h = title.charCodeAt(i) + ((h << 5) - h);
            return GRADIENTS[Math.abs(h) % GRADIENTS.length];
        }

        function parseEpNum(label) {
            const m = String(label || '').match(/(\d+(?:\.\d+)?)/);
            return m ? parseFloat(m[1]) : 9999;
        }

        function getSeasonLabel(anime) {
            if (anime.type === 'Movie') {
                return anime.broadcastYear ? `${anime.broadcastYear}年 映画` : '映画';
            }
            if (anime.broadcastYear && anime.broadcastCour) return `${anime.broadcastYear}年${anime.broadcastCour}`;
            if (anime.broadcastYear) return `${anime.broadcastYear}年`;
            return '';
        }

        function getSeasonSortKey(anime) {
            const y = parseInt(anime.broadcastYear, 10) || 0;
            const cMap = { '冬': 1, '春': 2, '夏': 3, '秋': 4 };
            const c = cMap[anime.broadcastCour] || 0;
            return y * 10 + c;
        }

        function formatWatchedAt(val) {
            if (!val) return '';
            const md = String(val).match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (md) return `${md[1]}年${parseInt(md[2], 10)}月${parseInt(md[3], 10)}日`;
            const m = String(val).match(/^(\d{4})-(\d{2})$/);
            return m ? `${m[1]}年${parseInt(m[2], 10)}月` : val;
        }

        // watchedAt の書式ゆれ（YYYY-MM-DD / YYYY-MM / YYYY年夏 / YYYY）を {year, month, day} に正規化する
        function parseWatchedAt(val) {
            if (!val) return null;
            const s = String(val).trim();
            let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
            if (m) return { year: +m[1], month: +m[2], day: +m[3] };
            m = s.match(/^(\d{4})-(\d{1,2})$/);
            if (m) return { year: +m[1], month: +m[2], day: null };
            m = s.match(/^(\d{4})年(冬|春|夏|秋)$/);
            if (m) return { year: +m[1], month: { '冬': 1, '春': 4, '夏': 7, '秋': 10 }[m[2]], day: null };
            m = s.match(/^(\d{4})$/);
            if (m) return { year: +m[1], month: null, day: null };
            return null;
        }

        function getAnimeAllTags(anime) {
            const set = new Set();
            if (anime.type === 'Movie') set.add('映画');
            const s = getSeasonLabel(anime);
            if (s && s !== '映画') set.add(s);
            (anime.tags || []).forEach(t => { if (t && t.trim()) set.add(t.trim()); });
            return [...set];
        }

        function getScoreBadgeClass(score) {
            if (typeof score !== 'number') return 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
            if (score >= 8) return 'gold-badge';
            if (score >= 7) return 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30';
            if (score >= 6) return 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30';
            if (score >= 5) return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
            if (score >= 4) return 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200';
            return 'bg-rose-500/20 text-rose-700 dark:text-rose-300';
        }

        function getTierLabel(total100) {
            if (total100 === null || isNaN(total100)) return '未採点';
            if (total100 >= 90) return 'Tier SS';
            if (total100 >= 85) return 'Tier S+';
            if (total100 >= 80) return 'Tier S';
            if (total100 >= 75) return 'Tier A+';
            if (total100 >= 70) return 'Tier A';
            if (total100 >= 60) return 'Tier B';
            if (total100 >= 50) return 'Tier C';
            if (total100 >= 40) return 'Tier D';
            return 'Tier E';
        }

        function getTierBadgeClass(total100) {
            if (total100 === null || isNaN(total100)) return 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400';
            if (total100 >= 85) return 'gold-badge';
            if (total100 >= 80) return 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40';
            if (total100 >= 75) return 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40';
            if (total100 >= 70) return 'bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/40';
            if (total100 >= 60) return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30';
            return 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300';
        }

        function isGodEpisode(ep, scale) {
            // 神回は7点方式で8点のときのみ（50点方式の映画は対象外）
            if (scale === 50) return false;
            return Boolean(ep && typeof ep.score === 'number' && ep.score === 8);
        }

        // 横田シート採点方式 厳密計算
        function calcYokotaScores(y, anime) {
            if (!y) return { scored: false, story: 0, quality: 0, character: 0, overall: 0 };
            const n = (k, def = 0) => (typeof y[k] === 'number' && !isNaN(y[k]) ? y[k] : def);
            // STORY（/20）：横田シート（アニメ分析点数計算シート）の厳密係数
            const story =
                n('setting') * (6 / 30) +
                n('structure') * (8 / 30) +
                n('conflict') * (8 / 30) +
                n('arc') * (10 / 30) +
                n('theme') * (4 / 30) +
                n('dialogue') * (4 / 30) +
                n('storyOverall') * (20 / 30) +
                n('scriptAdjust') * 1.0;

            // QUALITY（/15）：作画の重みは「視聴年−放送年」で変動するシートの式どおり
            let artWeight = 1 / 5;
            if (anime) {
                const by = typeof anime.broadcastYear === 'number' ? anime.broadcastYear : parseInt(anime.broadcastYear, 10);
                const wm = String(anime.watchedAt || '').match(/\d{4}/);
                const wy = wm ? parseInt(wm[0], 10) : NaN;
                if (!isNaN(by) && !isNaN(wy)) artWeight = (1 + (wy - by) / 50) / 5;
            }
            const quality = (
                n('art') * artWeight +
                n('direction') * (10 / 25) +
                n('music') * (5 / 25) +
                n('voice') * (5 / 25)
            ) * (15 / 10);

            // CHARACTER（/15）：分母28の係数 × 15/10
            const character = (
                n('design') * (2 / 28) +
                n('motivation') * (5 / 28) +
                n('depth') * (10 / 28) +
                n('relationship') * (6 / 28) +
                n('growth') * (5 / 28)
            ) * (15 / 10);

            const overall = story + quality + character;
            return {
                scored: Boolean(y.scored),
                story,
                quality,
                character,
                overall
            };
        }

        // 各話評価(50点) + 全体評価(50点) = 総合点(100点)
        function calcAnimeMetrics(anime) {
            const eps = anime.episodes || [];
            const scoredEps = eps.filter(e => typeof e.score === 'number' && !isNaN(e.score));
            const epCount = eps.length;
            const scale = anime.scoreScale === 5 ? 5 : anime.scoreScale === 50 ? 50 : 7;
            const avgRaw = scoredEps.length > 0
                ? scoredEps.reduce((s, e) => s + e.score, 0) / scoredEps.length
                : null;
            // avg7 は7点満点へ換算した平均（旧5点方式は ×7/5 で換算）
            const avg7 = avgRaw !== null ? (scale === 5 ? (avgRaw * 7) / 5 : scale === 50 ? (avgRaw * 7) / 50 : avgRaw) : null;
            const fifty = avgRaw !== null ? (avgRaw / scale) * 50 : null;
            const maxScore = scoredEps.length > 0 ? Math.max(...scoredEps.map(e => e.score)) : 0;
            const bestCount = eps.filter(ep => isGodEpisode(ep, scale)).length;

            const yokotaCalc = calcYokotaScores(anime.yokota, anime);
            let total100 = null;
            if (fifty !== null && yokotaCalc.scored) {
                total100 = fifty + yokotaCalc.overall;
            } else if (yokotaCalc.scored) {
                total100 = yokotaCalc.overall * 2;
            }
            // 総合得点の直接入力がある場合はそちらを優先
            const isManual = typeof anime.manualTotal === 'number' && !isNaN(anime.manualTotal);
            if (isManual) total100 = anime.manualTotal;
            return { epCount, scoredCount: scoredEps.length, avgRaw, avg7, fifty, maxScore, bestCount, yokotaCalc, total100, scoreScale: scale, isManual };
        }

        let toastTimer = null;
        function showToast(msg) {
            const el = document.getElementById('toast');
            el.textContent = msg;
            el.classList.remove('hidden');
            el.classList.add('toast-anim');
            clearTimeout(toastTimer);
            toastTimer = setTimeout(() => {
                el.classList.add('hidden');
                el.classList.remove('toast-anim');
            }, 3000);
        }

        /**
         * ============================================================
         * ローカルストレージ管理（元ファイル非変更）
         * ============================================================
         */
        function hydrateAnime(item) {
            return {
                id: item.id || ('anime_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
                title: item.title || '無題の作品',
                status: ['watching', 'completed', 'plan', 'on_hold', 'dropped'].includes(item.status) ? item.status : 'completed',
                type: item.type === 'Movie' ? 'Movie' : 'TV',
                source: item.source || 'ローカル追加',
                slideScore: typeof item.slideScore === 'number' ? item.slideScore : null,
                slideTier: item.slideTier || '',
                manualTotal: (typeof item.manualTotal === 'number' && !isNaN(item.manualTotal)) ? item.manualTotal : null,
                scoreScale: item.scoreScale === 5 ? 5 : item.scoreScale === 50 ? 50 : 7,
                totalEpisodes: item.totalEpisodes || '',
                studio: item.studio || '',
                broadcastYear: item.broadcastYear || '',
                broadcastCour: item.broadcastCour || '',
                watchedAt: item.watchedAt || '',
                tags: Array.isArray(item.tags) ? item.tags : [],
                imageUrl: item.imageUrl || '',
                bannerImage: item.bannerImage || '',
                officialUrl: item.officialUrl || '',
                relations: Array.isArray(item.relations) ? item.relations : [],
                summary: item.summary || '',
                yokota: item.yokota ? { ...createDefaultYokota(5, false), ...item.yokota } : createDefaultYokota(5, false),
                episodes: Array.isArray(item.episodes) ? item.episodes.map(e => ({
                    ...e,
                    id: e.id || ('ep_' + Math.random().toString(36).slice(2, 8)),
                    num: e.num ?? parseEpNum(e.label),
                    author: e.author || '横田',
                    isBest: Boolean(e.isBest)
                })) : [],
                otherReviews: Array.isArray(item.otherReviews) ? item.otherReviews : []
            };
        }

        function loadData() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY_DATA);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        // 重複IDを除外しつつ読み込み
                        const seenIds = new Set();
                        state.animes = [];
                        parsed.forEach(item => {
                            const h = hydrateAnime(item);
                            if (!seenIds.has(h.id)) {
                                seenIds.add(h.id);
                                state.animes.push(h);
                            }
                        });
                        // 既存ローカルデータの同ID作品に otherReviews / watchedAt / slideScore / slideTier が未設定の場合のみ安全補完
                        let enriched = false;
                        state.animes.forEach(a => {
                            const initMatch = INITIAL_ANIMES.find(init => init.id === a.id);
                            if (!initMatch) return;
                            if ((!a.otherReviews || a.otherReviews.length === 0) && Array.isArray(initMatch.otherReviews) && initMatch.otherReviews.length > 0) {
                                a.otherReviews = initMatch.otherReviews;
                                enriched = true;
                            }
                            if (!a.watchedAt && initMatch.watchedAt) {
                                a.watchedAt = initMatch.watchedAt;
                                enriched = true;
                            }
                            if (a.slideScore === null && typeof initMatch.slideScore === 'number') {
                                a.slideScore = initMatch.slideScore;
                                enriched = true;
                            }
                            if (!a.slideTier && initMatch.slideTier) {
                                a.slideTier = initMatch.slideTier;
                                enriched = true;
                            }
                        });
                        if (enriched) saveData();
                        return;
                    }
                }
            } catch (_) {}
            state.animes = INITIAL_ANIMES.map(hydrateAnime);
            saveData();
        }

        function countTotalEpisodesInList(list) {
            if (!Array.isArray(list)) return 0;
            return list.reduce((sum, a) => sum + (Array.isArray(a.episodes) ? a.episodes.length : 0), 0);
        }

        function loadAutoBackups() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY_AUTO_BACKUPS);
                if (!raw) return [];
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) ? parsed : [];
            } catch (_) {
                return [];
            }
        }

        function saveAutoBackupsList(list) {
            const trimmed = Array.isArray(list) ? list.slice(0, MAX_AUTO_BACKUPS) : [];
            // 容量上限に達した場合は古い世代から削って保存を試みる
            while (trimmed.length > 0) {
                try {
                    localStorage.setItem(STORAGE_KEY_AUTO_BACKUPS, JSON.stringify(trimmed));
                    return true;
                } catch (_) {
                    trimmed.pop();
                }
            }
            try {
                localStorage.setItem(STORAGE_KEY_AUTO_BACKUPS, '[]');
            } catch (_) {}
            return false;
        }

        function pushAutoBackupSnapshot(prevRaw) {
            if (!prevRaw) return;
            try {
                const prevParsed = JSON.parse(prevRaw);
                if (!Array.isArray(prevParsed) || prevParsed.length === 0) return;
                const backups = loadAutoBackups();
                backups.unshift({
                    id: 'bk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                    savedAt: new Date().toISOString(),
                    workCount: prevParsed.length,
                    epCount: countTotalEpisodesInList(prevParsed),
                    data: prevParsed
                });
                saveAutoBackupsList(backups);
            } catch (_) {}
        }

        function saveData() {
            const nextRaw = JSON.stringify(state.animes);
            try {
                const prevRaw = localStorage.getItem(STORAGE_KEY_DATA);
                if (prevRaw && prevRaw !== nextRaw) {
                    pushAutoBackupSnapshot(prevRaw);
                }
            } catch (_) {}

            try {
                localStorage.setItem(STORAGE_KEY_DATA, nextRaw);
            } catch (_) {
                // 本体保存が容量不足になった場合は自動バックアップを減らして再試行
                try {
                    const backups = loadAutoBackups();
                    while (backups.length > 0) {
                        backups.pop();
                        saveAutoBackupsList(backups);
                        try {
                            localStorage.setItem(STORAGE_KEY_DATA, nextRaw);
                            return;
                        } catch (__) {}
                    }
                } catch (_) {}
                showToast('保存容量の上限に達しました');
            }
            scheduleGithubSync();
        }

        /**
         * ============================================================
         * AniList GraphQL API 連携
         * ============================================================
         */
        const GENRE_JA_MAP = {
            Action: 'アクション', Adventure: '冒険', Comedy: 'コメディ', Drama: 'ドラマ',
            Fantasy: 'ファンタジー', Mecha: 'ロボット', Music: '音楽', Mystery: 'ミステリー',
            Psychological: '心理', Romance: '恋愛', 'Sci-Fi': 'SF', 'Slice of Life': '日常',
            Sports: 'スポーツ', Supernatural: '超常', Thriller: 'サスペンス'
        };
        const JA_TO_EN_GENRE = {
            ...Object.fromEntries(Object.entries(GENRE_JA_MAP).map(([en, ja]) => [ja, en])),
            'ラブコメ': 'Romance',
            '青春': 'Drama',
            '学園': 'Slice of Life',
            'バトル': 'Action',
            '異世界': 'Fantasy',
            'バンド': 'Music',
            '舞台': 'Drama',
            'ミュージカル': 'Music',
            '推理': 'Mystery',
            'ループ': 'Sci-Fi',
            '群像劇': 'Drama',
            '百合': 'Romance',
            '歴史': 'Drama',
            '魔法': 'Fantasy',
            '感動': 'Drama',
            'ギャグ': 'Comedy'
        };
        const STUDIO_JA_TO_EN = {
            '京都アニメーション': 'Kyoto Animation',
            'マッドハウス': 'Madhouse',
            'キネマシトラス': 'Kinema Citrus',
            '動画工房': 'Doga Kobo',
            'サンライズ': 'Sunrise',
            '東映アニメーション': 'Toei Animation',
            'スタジオバインド': 'Studio Bind',
            'ボンズ': 'Bones',
            'ラパントラック': 'Lapin Track',
            'タツノコプロ': 'Tatsunoko Production',
            'サンジゲン': 'SANZIGEN',
            'エイトビット': '8-bit',
            'スタジオKAI': 'Studio Kai',
            '朱夏': 'Shuka',
            'コミックス・ウェーブ・フィルム': 'CoMix Wave Films',
            '日本アニメーション': 'Nippon Animation',
            'スタジオディーン': 'Studio Deen',
            'シンエイ動画': 'Shin-Ei Animation',
            'ライデンフィルム': 'LIDENFILMS',
            'パッショーネ': 'Passione',
            'サテライト': 'Satelight',
            'ぴえろ': 'Pierrot',
            'ドライブ': 'Drive',
            'Studio五組': 'Studio Gokumi'
        };

        function normalizeTitleForMatch(str) {
            return String(str || '')
                .normalize('NFKC')
                .toLowerCase()
                .replace(/[\s　!！?？・:：;；~～ー\-―「」『』()（）\[\]【】.,、。'"’”]/g, '');
        }

        function isAnimeAlreadyRegistered(title, existingNormList) {
            const norm = normalizeTitleForMatch(title);
            if (!norm) return true;
            return existingNormList.some(ex => {
                if (!ex) return false;
                if (ex === norm) return true;
                if (norm.length >= 5 && ex.length >= 5 && (ex.includes(norm) || norm.includes(ex))) return true;
                return false;
            });
        }

        function getYokotaTasteProfile() {
            const watched = state.animes
                .filter(a => a.status === 'completed' || a.status === 'watching')
                .map(a => {
                    const m = calcAnimeMetrics(a);
                    const score = m.total100 !== null ? m.total100 : (m.fifty !== null ? m.fifty * 2 : null);
                    return { anime: a, score };
                })
                .filter(x => x.score !== null)
                .sort((a, b) => b.score - a.score);

            const highRated = watched.filter(x => x.score >= 75);
            const basisWorks = (highRated.length >= 3 ? highRated : watched).slice(0, 8);

            const studioMap = new Map();
            const genreMap = new Map();

            basisWorks.forEach(({ anime, score }) => {
                const st = (anime.studio || '').trim();
                if (st) {
                    if (!studioMap.has(st)) {
                        studioMap.set(st, { studioJa: st, studioEn: STUDIO_JA_TO_EN[st] || st, sum: 0, count: 0, repTitle: anime.title, topScore: score });
                    }
                    const sObj = studioMap.get(st);
                    sObj.sum += score;
                    sObj.count += 1;
                    if (score > sObj.topScore) {
                        sObj.topScore = score;
                        sObj.repTitle = anime.title;
                    }
                }
                (anime.tags || []).forEach(tag => {
                    const en = JA_TO_EN_GENRE[tag];
                    if (!en) return;
                    if (!genreMap.has(en)) {
                        genreMap.set(en, { genreEn: en, tagJa: tag, sum: 0, count: 0, repTitle: anime.title, topScore: score });
                    }
                    const gObj = genreMap.get(en);
                    gObj.sum += score;
                    gObj.count += 1;
                    if (score > gObj.topScore) {
                        gObj.topScore = score;
                        gObj.repTitle = anime.title;
                        gObj.tagJa = tag;
                    }
                });
            });

            const topStudios = [...studioMap.values()]
                .sort((a, b) => (b.sum / b.count + b.count * 2) - (a.sum / a.count + a.count * 2))
                .slice(0, 2);

            const topGenres = [...genreMap.values()]
                .sort((a, b) => (b.sum / b.count + b.count * 2) - (a.sum / a.count + a.count * 2))
                .slice(0, 3);

            return {
                topWorks: basisWorks.slice(0, 3).map(x => x.anime),
                topStudios,
                topGenres
            };
        }

        function parseAniListMedia(media) {
            if (!media) return null;
            const imageUrl = (media.coverImage && (media.coverImage.extraLarge || media.coverImage.large)) || '';
            let officialUrl = '';
            if (Array.isArray(media.externalLinks)) {
                const official = media.externalLinks.find(l => l.site === 'Official Site' && isValidHttpUrl(l.url))
                    || media.externalLinks.find(l => l.type === 'INFO' && isValidHttpUrl(l.url) && !/anilist|myanimelist|twitter|x\.com|youtube/i.test(l.url));
                if (official) officialUrl = official.url;
            }
            const seasonMap = { WINTER: '冬', SPRING: '春', SUMMER: '夏', FALL: '秋' };
            const studios = (media.studios && media.studios.nodes) || [];
            const studio = studios.length > 0 ? studios[0].name : '';

            const relLabel = { PREQUEL: '前作', SEQUEL: '続編', SIDE_STORY: '外伝', PARENT: '本編', SPIN_OFF: 'スピンオフ' };
            const relEdges = (media.relations && media.relations.edges) || [];
            const relations = relEdges
                .filter(e => e && e.node && e.node.type === 'ANIME' && relLabel[e.relationType])
                .slice(0, 4)
                .map(e => ({
                    relationType: relLabel[e.relationType],
                    title: (e.node.title && (e.node.title.native || e.node.title.romaji)) || ''
                }))
                .filter(r => r.title);

            const genres = (media.genres || []).map(g => GENRE_JA_MAP[g] || g).slice(0, 4);

            return {
                title: (media.title && (media.title.native || media.title.romaji)) || '',
                imageUrl,
                bannerImage: media.bannerImage || '',
                officialUrl,
                siteUrl: media.siteUrl || '',
                episodes: media.episodes || '',
                seasonYear: media.seasonYear || '',
                broadcastCour: seasonMap[media.season] || '',
                type: media.format === 'MOVIE' ? 'Movie' : 'TV',
                studio,
                genres,
                rawGenres: Array.isArray(media.genres) ? media.genres : [],
                relations,
                averageScore: media.averageScore || null
            };
        }

        async function fetchAniListCandidates(searchTitle) {
            const cleaned = String(searchTitle || '').replace(/（TV版）|\(TV版\)/g, '').replace(/～.*?～/g, '').trim();
            const query = `
                query ($search: String) {
                    Page(page: 1, perPage: 6) {
                        media(search: $search, type: ANIME) {
                            title { native romaji }
                            episodes
                            seasonYear
                            season
                            format
                            genres
                            averageScore
                            siteUrl
                            studios(isMain: true) { nodes { name } }
                            relations { edges { relationType node { type title { native romaji } } } }
                            coverImage { extraLarge large }
                            bannerImage
                            externalLinks { url site type }
                        }
                    }
                }
            `;
            const res = await fetch('https://graphql.anilist.co', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ query, variables: { search: cleaned || searchTitle } })
            });
            if (!res.ok) return [];
            const json = await res.json();
            const list = (json && json.data && json.data.Page && json.data.Page.media) || [];
            return list.map(parseAniListMedia).filter(Boolean);
        }

        async function fetchAniListRecommendations(profile) {
            const existingNormList = state.animes.map(a => normalizeTitleForMatch(a.title));
            const candidateMap = new Map();

            const pushCandidate = (mediaObj, reason, badgeLabel, priority) => {
                const parsed = parseAniListMedia(mediaObj);
                if (!parsed || !parsed.title) return;
                if (isAnimeAlreadyRegistered(parsed.title, existingNormList)) return;
                const key = normalizeTitleForMatch(parsed.title);
                if (!key || candidateMap.has(key)) return;
                candidateMap.set(key, {
                    ...parsed,
                    reason,
                    badgeLabel,
                    priority
                });
            };

            const postAniList = async (query, variables) => {
                const res = await fetch('https://graphql.anilist.co', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    body: JSON.stringify({ query, variables })
                });
                if (!res.ok) return null;
                return await res.json();
            };

            const mediaFields = `
                title { native romaji }
                episodes
                seasonYear
                season
                format
                genres
                averageScore
                siteUrl
                studios(isMain: true) { nodes { name } }
                coverImage { extraLarge large }
                bannerImage
                externalLinks { url site type }
            `;

            // 1. 高評価作品のAniList関連作品・推薦作品を取得（上位2作品）
            const relJaMap = { PREQUEL: '前作', SEQUEL: '続編', SIDE_STORY: '外伝', PARENT: '本編', SPIN_OFF: 'スピンオフ' };
            for (const work of (profile.topWorks || []).slice(0, 2)) {
                try {
                    const cleaned = String(work.title).replace(/（TV版）|\(TV版\)/g, '').replace(/～.*?～/g, '').trim();
                    const q = `
                        query ($search: String) {
                            Media(search: $search, type: ANIME) {
                                relations {
                                    edges {
                                        relationType
                                        node { type ${mediaFields} }
                                    }
                                }
                                recommendations(sort: RATING_DESC, perPage: 5) {
                                    nodes {
                                        mediaRecommendation { type ${mediaFields} }
                                    }
                                }
                            }
                        }
                    `;
                    const json = await postAniList(q, { search: cleaned || work.title });
                    const media = json && json.data && json.data.Media;
                    if (media) {
                        const relEdges = (media.relations && media.relations.edges) || [];
                        relEdges.forEach(edge => {
                            if (edge && edge.node && edge.node.type === 'ANIME' && relJaMap[edge.relationType]) {
                                pushCandidate(
                                    edge.node,
                                    `高評価の「${work.title}」の関連作品（${relJaMap[edge.relationType]}）`,
                                    '関連作品',
                                    1
                                );
                            }
                        });
                        const recNodes = (media.recommendations && media.recommendations.nodes) || [];
                        recNodes.forEach(node => {
                            if (node && node.mediaRecommendation && node.mediaRecommendation.type === 'ANIME') {
                                pushCandidate(
                                    node.mediaRecommendation,
                                    `高評価の「${work.title}」に似たAniList推薦作品`,
                                    'AniList推薦',
                                    2
                                );
                            }
                        });
                    }
                } catch (_) {}
            }

            // 2. 高評価作品と同じ制作スタジオの代表作を取得（上位1〜2スタジオ）
            for (const st of (profile.topStudios || []).slice(0, 2)) {
                try {
                    const q = `
                        query ($studio: String) {
                            Studio(search: $studio) {
                                name
                                media(sort: SCORE_DESC, perPage: 8) {
                                    nodes { type ${mediaFields} }
                                }
                            }
                        }
                    `;
                    const json = await postAniList(q, { studio: st.studioEn });
                    const nodes = (json && json.data && json.data.Studio && json.data.Studio.media && json.data.Studio.media.nodes) || [];
                    nodes.forEach(node => {
                        if (node && node.type === 'ANIME') {
                            pushCandidate(
                                node,
                                `高評価の「${st.repTitle}」と同じ制作スタジオ（${st.studioJa}）`,
                                '同じスタジオ',
                                3
                            );
                        }
                    });
                } catch (_) {}
            }

            // 3. 高評価作品のタグ・ジャンル傾向からAniList高評価作品を取得
            const targetGenres = (profile.topGenres || []).map(g => g.genreEn).slice(0, 2);
            if (targetGenres.length > 0) {
                try {
                    const q = `
                        query ($genres: [String]) {
                            Page(page: 1, perPage: 12) {
                                media(type: ANIME, genre_in: $genres, sort: SCORE_DESC, averageScore_greater: 75) {
                                    ${mediaFields}
                                }
                            }
                        }
                    `;
                    const json = await postAniList(q, { genres: targetGenres });
                    const list = (json && json.data && json.data.Page && json.data.Page.media) || [];
                    list.forEach(node => {
                        const matchedGenre = (profile.topGenres || []).find(g => Array.isArray(node.genres) && node.genres.includes(g.genreEn)) || profile.topGenres[0];
                        pushCandidate(
                            node,
                            `高評価の「${matchedGenre.repTitle}」と同じタグ・ジャンル（#${matchedGenre.tagJa}）`,
                            '同じジャンル',
                            4
                        );
                    });
                } catch (_) {}
            }

            return [...candidateMap.values()]
                .sort((a, b) => (a.priority - b.priority) || ((b.averageScore || 0) - (a.averageScore || 0)))
                .slice(0, 9);
        }

        async function bulkFetchMissingMedia() {
            let mediaTried = [];
            try { mediaTried = JSON.parse(localStorage.getItem('aninote_v3_media_tried') || '[]'); } catch (_) {}
            const triedSet = new Set(mediaTried);
            const targets = state.animes.filter(a => !isValidHttpUrl(a.imageUrl) || !a.studio || !isValidHttpUrl(a.officialUrl) || (!a.bannerImage && !triedSet.has(a.id)));
            if (targets.length === 0) {
                showToast('すべての作品に画像・スタジオ情報が登録済みです');
                return;
            }
            const btn = document.getElementById('bulkFetchMediaBtn');
            const label = document.getElementById('bulkFetchBtnText');
            btn.disabled = true;
            let updated = 0;

            for (let i = 0; i < targets.length; i++) {
                const anime = targets[i];
                label.textContent = `取得中 (${i + 1}/${targets.length})...`;
                try {
                    const cands = await fetchAniListCandidates(anime.title);
                    if (cands.length > 0) {
                        const info = cands[0];
                        let changed = false;
                        if (!isValidHttpUrl(anime.imageUrl) && info.imageUrl) { anime.imageUrl = info.imageUrl; changed = true; }
                        if (!isValidHttpUrl(anime.officialUrl) && info.officialUrl) { anime.officialUrl = info.officialUrl; changed = true; }
                        if (!anime.studio && info.studio) { anime.studio = info.studio; changed = true; }
                        if (!anime.totalEpisodes && info.episodes) { anime.totalEpisodes = info.episodes; changed = true; }
                        if (!anime.bannerImage && info.bannerImage) { anime.bannerImage = info.bannerImage; changed = true; }
                        if (!anime.bannerImage && !triedSet.has(anime.id)) { triedSet.add(anime.id); try { localStorage.setItem('aninote_v3_media_tried', JSON.stringify([...triedSet])); } catch (_) {} }
                        if ((!anime.relations || anime.relations.length === 0) && info.relations.length > 0) { anime.relations = info.relations; changed = true; }
                        if (changed) {
                            updated++;
                            saveData();
                        }
                    }
                } catch (_) {}
                await new Promise(r => setTimeout(r, 700));
            }
            btn.disabled = false;
            label.textContent = '画像・スタジオを一括取得';
            renderCurrentView();
            if (updated > 0) {
                // 取得した情報をその場でGitHubへ即時保存し、再読み込み後も残るようにする
                try { await pushToGithub(false); } catch (_) {}
                showToast(`${updated}作品のキービジュアル・スタジオ情報を更新し、保存しました`);
            } else {
                showToast('新しい情報は取得できませんでした');
            }
        }

        /**
         * ============================================================
         * ナビゲーション & 画面切替
         * ============================================================
         */
        function updateNavBadges() {
            const watchingCount = state.animes.filter(a => a.status === 'watching').length;
            const planCount = state.animes.filter(a => a.status === 'plan').length;

            const wBadge = document.getElementById('navWatchingBadge');
            wBadge.textContent = watchingCount;
            wBadge.classList.toggle('hidden', watchingCount === 0);

            const pBadge = document.getElementById('navPlanBadge');
            pBadge.textContent = planCount;
            pBadge.classList.toggle('hidden', planCount === 0);

            document.querySelectorAll('.bottom-nav-btn').forEach(btn => {
                const isActive = !state.currentAnimeId && btn.dataset.mainTab === state.mainTab;
                btn.classList.toggle('text-amber-500', isActive);
                btn.classList.toggle('dark:text-amber-400', isActive);
                btn.classList.toggle('bg-amber-500/10', isActive);
                btn.classList.toggle('text-slate-500', !isActive);
                btn.classList.toggle('dark:text-slate-400', !isActive);
            });
        }

        function switchMainTab(tab) {
            state.mainTab = tab;
            state.currentAnimeId = null;
            document.getElementById('viewWatching').classList.toggle('hidden', tab !== 'watching');
            document.getElementById('viewArchive').classList.toggle('hidden', tab !== 'archive');
            document.getElementById('viewAdd').classList.toggle('hidden', tab !== 'add');
            document.getElementById('viewSuggest').classList.toggle('hidden', tab !== 'suggest');
            document.getElementById('viewDetail').classList.add('hidden');

            updateNavBadges();
            renderCurrentView();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function openAnimeDetail(animeId, fromTab = state.mainTab, focusEpId = null) {
            state.previousTab = fromTab;
            state.currentAnimeId = animeId;
            state.detailTab = 'episodes';
            state.activeEpAuthor = '横田';
            document.getElementById('viewWatching').classList.add('hidden');
            document.getElementById('viewArchive').classList.add('hidden');
            document.getElementById('viewAdd').classList.add('hidden');
            document.getElementById('viewSuggest').classList.add('hidden');
            document.getElementById('viewDetail').classList.remove('hidden');

            updateNavBadges();
            renderDetailView();
            if (focusEpId) {
                const targetEl = document.getElementById(`ep-card-${focusEpId}`);
                if (targetEl) {
                    targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    targetEl.classList.add('ring-2', 'ring-amber-400');
                    setTimeout(() => targetEl.classList.remove('ring-2', 'ring-amber-400'), 1600);
                    return;
                }
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function renderCurrentView() {
            updateNavBadges();
            if (state.currentAnimeId) {
                renderDetailView();
            } else if (state.mainTab === 'watching') {
                renderWatchingView();
            } else if (state.mainTab === 'archive') {
                renderArchiveView();
            } else if (state.mainTab === 'suggest') {
                renderSuggestView();
            }
        }

        /**
         * ============================================================
         * TAB 1: 視聴中ビュー描画
         * ============================================================
         */
        function renderWatchingView() {
            const list = state.animes.filter(a => a.status === 'watching');
            document.getElementById('watchingCountBadge').textContent = `${list.length}作品`;
            const grid = document.getElementById('watchingGrid');
            const empty = document.getElementById('watchingEmpty');
            grid.innerHTML = '';

            if (list.length === 0) {
                empty.classList.remove('hidden');
                return;
            }
            empty.classList.add('hidden');

            list.forEach(anime => {
                const m = calcAnimeMetrics(anime);
                const sortedEps = [...anime.episodes].sort((a, b) => (a.num ?? parseEpNum(a.label)) - (b.num ?? parseEpNum(b.label)));
                const latestEp = sortedEps.length > 0 ? sortedEps[sortedEps.length - 1] : null;
                const nextNum = getNextQuickEpNum(anime);

                const totalEpNum = parseInt(anime.totalEpisodes, 10) || 0;
                const progressPct = totalEpNum > 0
                    ? Math.min(100, Math.round((m.epCount / totalEpNum) * 100))
                    : Math.min(100, m.epCount * 8);

                const hasImage = isValidHttpUrl(anime.imageUrl);
                const grad = getGradient(anime.title);
                const seasonLabel = getSeasonLabel(anime);

                const card = document.createElement('article');
                card.className = 'cine-card bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 rounded-3xl overflow-hidden shadow-xl flex flex-col';

                card.innerHTML = `
                    <div class="watch-open-detail relative h-40 bg-gradient-to-br ${grad} p-4 flex flex-col justify-between cursor-pointer overflow-hidden">
                        ${hasImage ? `
                            <img src="${escapeHtml(anime.imageUrl)}" alt="${escapeHtml(anime.title)}" decoding="async" class="absolute inset-0 w-full h-full object-cover object-center" onerror="this.style.display='none'">
                            <div class="absolute inset-0 bg-gradient-to-t from-[#0B0F19]/95 via-[#0B0F19]/50 to-[#0B0F19]/30 pointer-events-none"></div>
                        ` : ''}
                        <div class="relative z-10 flex items-center justify-between gap-2">
                            <span class="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-brand-600 text-white">視聴中</span>
                            <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-black/50 text-white backdrop-blur-sm truncate">
                                ${seasonLabel ? escapeHtml(seasonLabel) : ''}${anime.studio ? (seasonLabel ? ' ・ ' : '') + escapeHtml(anime.studio) : ''}
                            </span>
                        </div>
                        <div class="relative z-10 space-y-2">
                            <div class="flex items-end justify-between gap-2">
                                <h3 class="text-base sm:text-lg font-extrabold text-white line-clamp-2 drop-shadow">${escapeHtml(anime.title)}</h3>
                                <span class="shrink-0 text-xs font-black px-2.5 py-1 rounded-xl gold-badge">
                                    ${m.fifty !== null ? `${m.fifty.toFixed(1)}/50` : '未採点'}
                                </span>
                            </div>
                            <div class="space-y-1">
                                <div class="flex items-center justify-between text-[10px] font-bold text-white/85">
                                    <span>視聴進捗</span>
                                    <span>${m.epCount} / ${totalEpNum > 0 ? `${totalEpNum}話` : '?話'}</span>
                                </div>
                                <div class="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                                    <div class="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all duration-300" style="width:${progressPct}%"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                        <div class="space-y-2">
                            <div class="flex items-center justify-between text-xs">
                                <span class="font-bold text-slate-500 dark:text-slate-400">最新の記録</span>
                                ${latestEp ? `<button type="button" class="edit-latest-btn text-amber-500 font-bold hover:underline">${escapeHtml(latestEp.label)}を編集</button>` : ''}
                            </div>
                            ${latestEp ? `
                                <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-white/5 space-y-1">
                                    <div class="flex items-center gap-2">
                                        <span class="text-xs font-extrabold">${escapeHtml(latestEp.label)}</span>
                                        <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${getScoreBadgeClass(latestEp.score)}">${typeof latestEp.score === 'number' ? `${latestEp.score}点` : '未採点'}</span>
                                        ${isGodEpisode(latestEp, anime.scoreScale) ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-black gold-badge">★神回</span>' : ''}
                                    </div>
                                    <p class="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">${escapeHtml(latestEp.review)}</p>
                                </div>
                            ` : `<p class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/40 text-xs text-slate-400">まだ感想がありません。「＋1話記録」からすぐ入力できます。</p>`}
                        </div>

                        <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                            <button type="button" class="plus-one-btn flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-md shadow-brand-600/20 transition-all active:scale-95">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
                                <span>＋1話記録（${nextNum}話）</span>
                            </button>
                            <button type="button" class="complete-btn inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 text-xs font-bold transition-colors">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                                <span>視聴完了（採点へ）</span>
                            </button>
                        </div>
                    </div>
                `;

                card.querySelector('.watch-open-detail').addEventListener('click', () => openAnimeDetail(anime.id, 'watching'));
                const editBtn = card.querySelector('.edit-latest-btn');
                if (editBtn && latestEp) {
                    editBtn.addEventListener('click', () => {
                        state.currentAnimeId = anime.id;
                        openEpisodeModal(latestEp);
                    });
                }
                card.querySelector('.plus-one-btn').addEventListener('click', () => {
                    openQuickRecordModal(anime.id);
                });
                card.querySelector('.complete-btn').addEventListener('click', () => {
                    anime.status = 'completed';
                    if (!anime.watchedAt) {
                        const now = new Date();
                        anime.watchedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                    }
                    saveData();
                    renderWatchingView();
                    updateNavBadges();
                    showToast(`「${anime.title}」を完了に移動しました。横田式17項目を採点できます`);
                    openYokotaModal(anime.id);
                });

                grid.appendChild(card);
            });
        }

        /**
         * ============================================================
         * TAB 2: アーカイブビュー描画
         * ============================================================
         */
        function evaluateRecordChecks(anime) {
            const issues = [];

            // 1. 採点シート17項目の中で未入力の項目があるか
            const y = anime.yokota;
            if (!y || !y.scored) {
                issues.push({ type: 'yokota', text: '採点シート17項目が未入力' });
            } else {
                const allKeys = YOKOTA_SCHEMA.flatMap(g => g.items.map(i => i.key));
                const missingCount = allKeys.filter(k => typeof y[k] !== 'number' || isNaN(y[k])).length;
                if (missingCount > 0) {
                    issues.push({ type: 'yokota', text: `採点シート17項目に未入力あり（${missingCount}項目）` });
                }
            }

            // 2. 各話の点数が抜けている話があるか
            const unscoredEps = (anime.episodes || []).filter(e => typeof e.score !== 'number' || isNaN(e.score));
            if (unscoredEps.length > 0) {
                const labels = unscoredEps.slice(0, 3).map(e => e.label).join('・') +
                    (unscoredEps.length > 3 ? ` ほか${unscoredEps.length - 3}話` : '');
                issues.push({ type: 'epScore', text: `各話の点数抜けあり（${labels}）` });
            }

            // 3. 総話数まで記録したのにステータスが完了になっていないか
            const totalEp = parseInt(anime.totalEpisodes, 10) || 0;
            const epCount = (anime.episodes || []).length;
            const needsComplete = totalEp > 0 && epCount >= totalEp && anime.status !== 'completed';
            if (needsComplete) {
                issues.push({ type: 'status', text: `総話数（${totalEp}話）まで記録済みですが完了になっていません` });
            }

            // 4. 総評がまだ書かれていないか
            if (!anime.summary || !anime.summary.trim()) {
                issues.push({ type: 'summary', text: '総評が未入力' });
            }

            // 5. 完了扱いだが記録話数が全話数に届いていないか（完了でよいか判断用）
            const completedShort = anime.status === 'completed' && totalEp > 0 && epCount < totalEp;
            if (completedShort) {
                issues.push({ type: 'statusShort', text: `完了扱いですが記録は${epCount}/${totalEp}話（あと${totalEp - epCount}話）` });
            }

            return { issues, needsComplete, needsRevert: completedShort };
        }

        function renderRecordCheck() {
            const section = document.getElementById('recordCheckSection');
            if (!section) return;

            const flagged = state.animes
                .map(anime => ({ anime, ...evaluateRecordChecks(anime) }))
                .filter(entry => entry.issues.length > 0);

            if (flagged.length === 0) {
                section.innerHTML = `
                    <div class="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                        </svg>
                        <span>記録チェック：問題なし</span>
                    </div>
                `;
                return;
            }

            section.innerHTML = `
                <div class="space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <span class="w-2 h-2 rounded-full bg-amber-400 shrink-0"></span>
                            <h3 class="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">記録チェック</h3>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">${flagged.length}作品に確認事項</span>
                        </div>
                    </div>
                    <div id="recordCheckList" class="space-y-2 max-h-60 overflow-y-auto pr-1"></div>
                </div>
            `;

            const listEl = section.querySelector('#recordCheckList');
            flagged.forEach(({ anime, issues, needsComplete, needsRevert }) => {
                const row = document.createElement('div');
                row.className = 'flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10';

                row.innerHTML = `
                    <div class="min-w-0 space-y-1">
                        <button type="button" class="rc-open-detail text-left text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white hover:text-amber-500 dark:hover:text-amber-400 transition-colors truncate block max-w-full">
                            ${escapeHtml(anime.title)}
                        </button>
                        <div class="flex flex-wrap gap-1.5">
                            ${issues.map(iss => `<span class="text-[11px] font-medium px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">${escapeHtml(iss.text)}</span>`).join('')}
                        </div>
                    </div>
                    ${needsComplete ? `
                        <button type="button" class="rc-complete-btn shrink-0 self-start sm:self-center px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors">
                            完了に変更
                        </button>
                    ` : ''}
                    ${needsRevert ? `
                        <button type="button" class="rc-revert-btn shrink-0 self-start sm:self-center px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-xs font-bold transition-colors">
                            視聴中に戻す
                        </button>
                    ` : ''}
                `;

                row.querySelector('.rc-open-detail').addEventListener('click', () => openAnimeDetail(anime.id, 'archive'));
                const revertBtn = row.querySelector('.rc-revert-btn');
                if (revertBtn) {
                    revertBtn.addEventListener('click', () => {
                        anime.status = 'watching';
                        saveData();
                        updateNavBadges();
                        renderArchiveView();
                        showToast(`「${anime.title}」のステータスを視聴中に戻しました`);
                    });
                }
                const completeBtn = row.querySelector('.rc-complete-btn');
                if (completeBtn) {
                    completeBtn.addEventListener('click', () => {
                        anime.status = 'completed';
                        if (!anime.watchedAt) {
                            const now = new Date();
                            anime.watchedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                        }
                        saveData();
                        updateNavBadges();
                        renderArchiveView();
                        showToast(`「${anime.title}」のステータスを視聴完了に変更しました`);
                    });
                }
                listEl.appendChild(row);
            });
        }

        function renderArchiveView() {
            renderRecordCheck();

            // 統計更新
            const totalWorks = state.animes.length;
            const totalEps = state.animes.reduce((s, a) => s + (a.episodes ? a.episodes.length : 0), 0);
            const bestEps = state.animes.reduce((s, a) => s + (a.episodes || []).filter(ep => isGodEpisode(ep, a.scoreScale)).length, 0);
            const scored100 = state.animes.map(a => calcAnimeMetrics(a).total100).filter(v => v !== null);
            const avg100 = scored100.length > 0 ? (scored100.reduce((s, v) => s + v, 0) / scored100.length).toFixed(1) : '-';

            document.getElementById('statWorks').textContent = totalWorks;
            document.getElementById('statEpisodes').textContent = totalEps;
            document.getElementById('statAvg100').textContent = avg100;
            document.getElementById('statBestEps').textContent = bestEps;

            const bestModeCountEl = document.getElementById('archiveBestModeCount');
            if (bestModeCountEl) bestModeCountEl.textContent = `(${bestEps}話)`;

            // アーカイブ表示モード切替バーのスタイル更新
            document.querySelectorAll('.archive-mode-btn').forEach(btn => {
                const active = btn.dataset.archiveMode === state.archiveViewMode;
                btn.className = `archive-mode-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    active ? 'gold-badge' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`;
            });

            // ステータスピルのスタイル更新
            document.querySelectorAll('.archive-status-pill').forEach(btn => {
                const active = btn.dataset.status === state.archiveStatusFilter;
                btn.className = `archive-status-pill px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    active
                        ? 'gold-badge'
                        : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                }`;
            });

            // スタジオ・視聴時期・タグ選択肢更新
            const studioSelect = document.getElementById('studioFilter');
            const studios = [...new Set(state.animes.map(a => (a.studio || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ja'));
            studioSelect.innerHTML = '<option value="all">すべてのスタジオ</option>' + studios.map(st => `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`).join('');
            studioSelect.value = studios.includes(state.studioFilter) ? state.studioFilter : 'all';

            const watchedSelect = document.getElementById('watchedFilter');
            const watchedMonths = [...new Set(state.animes.map(a => a.watchedAt).filter(Boolean))].sort().reverse();
            watchedSelect.innerHTML = '<option value="all">すべての視聴時期</option>' +
                watchedMonths.map(w => `<option value="${escapeHtml(w)}">${escapeHtml(formatWatchedAt(w))}</option>`).join('') +
                '<option value="unset">視聴時期 未設定</option>';
            watchedSelect.value = state.watchedFilter;

            const tagCount = new Map();
            state.animes.forEach(a => getAnimeAllTags(a).forEach(t => tagCount.set(t, (tagCount.get(t) || 0) + 1)));
            const topTags = [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18);
            const tagBar = document.getElementById('tagChipsBar');
            tagBar.innerHTML = '';
            const makeChip = (label, val) => {
                const b = document.createElement('button');
                const active = state.selectedTag === val;
                b.type = 'button';
                b.className = `shrink-0 px-3 py-1 rounded-full text-xs font-bold transition-all ${
                    active ? 'bg-brand-600 text-white' : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                }`;
                b.textContent = label;
                b.addEventListener('click', () => {
                    state.selectedTag = val;
                    renderArchiveView();
                });
                return b;
            };
            tagBar.appendChild(makeChip('すべてのタグ', 'all'));
            topTags.forEach(([t, c]) => tagBar.appendChild(makeChip(`#${t} (${c})`, t)));

            // フィルタリング
            const q = state.search.toLowerCase().trim();
            let list = state.animes.filter(a => {
                if (state.archiveStatusFilter !== 'all' && a.status !== state.archiveStatusFilter) return false;
                if (state.typeFilter !== 'all' && a.type !== state.typeFilter) return false;
                if (state.studioFilter !== 'all' && (a.studio || '') !== state.studioFilter) return false;
                if (state.watchedFilter !== 'all') {
                    if (state.watchedFilter === 'unset' && a.watchedAt) return false;
                    if (state.watchedFilter !== 'unset' && a.watchedAt !== state.watchedFilter) return false;
                }
                if (state.selectedTag !== 'all' && !getAnimeAllTags(a).includes(state.selectedTag)) return false;
                if (q) {
                    const epText = (a.episodes || []).map(e => `${e.label} ${e.plot || ''} ${e.review}`).join(' ');
                    const hay = `${a.title} ${a.studio || ''} ${a.summary || ''} ${epText} ${getAnimeAllTags(a).join(' ')}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            });

            // ソート
            const withMetrics = list.map(a => ({ anime: a, m: calcAnimeMetrics(a) }));
            withMetrics.sort((x, y) => {
                switch (state.sort) {
                    case 'total-desc': return (y.m.total100 ?? -1) - (x.m.total100 ?? -1);
                    case 'avg-desc': return (y.m.avg7 ?? -1) - (x.m.avg7 ?? -1);
                    case 'watched-desc': return (y.anime.watchedAt || '').localeCompare(x.anime.watchedAt || '');
                    case 'season-desc': return getSeasonSortKey(y.anime) - getSeasonSortKey(x.anime);
                    case 'ep-desc': return y.m.epCount - x.m.epCount;
                    case 'title-asc': return x.anime.title.localeCompare(y.anime.title, 'ja');
                    default: return 0;
                }
            });

            document.getElementById('archiveResultCount').textContent = `${withMetrics.length}件を表示中（全${state.animes.length}件）`;
            const hasFilter = state.search || state.typeFilter !== 'all' || state.studioFilter !== 'all' || state.watchedFilter !== 'all' || state.selectedTag !== 'all';
            document.getElementById('resetArchiveFiltersBtn').classList.toggle('hidden', !hasFilter);

            const container = document.getElementById('archiveContainer');
            const empty = document.getElementById('archiveEmpty');
            container.innerHTML = '';

            if (state.archiveViewMode === 'ranking') {
                renderArchiveRanking(withMetrics, container, empty);
                return;
            }
            if (state.archiveViewMode === 'best') {
                renderArchiveBestEpisodes(withMetrics, container, empty);
                return;
            }
            if (state.archiveViewMode === 'stats') {
                renderArchiveStats(container, empty);
                return;
            }
            if (state.archiveViewMode === 'series') {
                renderArchiveSeries(withMetrics, container, empty);
                return;
            }
            if (state.archiveViewMode === 'moviecal') {
                renderArchiveMovieCalendar(container, empty);
                return;
            }

            if (withMetrics.length === 0) {
                empty.classList.remove('hidden');
                return;
            }
            empty.classList.add('hidden');

            if (state.groupBy === 'none') {
                const grid = document.createElement('div');
                grid.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5';
                withMetrics.forEach(({ anime, m }) => grid.appendChild(createArchiveCard(anime, m)));
                container.appendChild(grid);
            } else {
                const groups = new Map();
                withMetrics.forEach(item => {
                    const key = state.groupBy === 'season'
                        ? (getSeasonLabel(item.anime) || '放送時期 未設定')
                        : (formatWatchedAt(item.anime.watchedAt) || '視聴時期 未設定');
                    if (!groups.has(key)) groups.set(key, []);
                    groups.get(key).push(item);
                });
                groups.forEach((items, groupName) => {
                    const sec = document.createElement('section');
                    sec.className = 'space-y-3';
                    sec.innerHTML = `
                        <div class="flex items-center gap-2 px-1">
                            <h3 class="text-sm sm:text-base font-extrabold text-amber-500 dark:text-amber-400">${escapeHtml(groupName)}</h3>
                            <span class="text-xs text-slate-400">(${items.length}作品)</span>
                        </div>
                    `;
                    const grid = document.createElement('div');
                    grid.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5';
                    items.forEach(({ anime, m }) => grid.appendChild(createArchiveCard(anime, m)));
                    sec.appendChild(grid);
                    container.appendChild(sec);
                });
            }
        }


        /**
         * ============================================================
         * シリーズ（フランチャイズ）統合
         * タイトルから期・クール等の表記を取り除いて系列を推定し、
         * relations（続編／前作）の情報で補強して作品を束ねる。
         * ============================================================
         */
        const SERIES_TITLE_OVERRIDES = {
            'リズと青い鳥': '響け！ユーフォニアム',
            '劇場版 響け！ユーフォニアム ～誓いのフィナーレ～': '響け！ユーフォニアム',
            '青春ブタ野郎はサンタクロースの夢を見ない': '青春ブタ野郎',
            "BanG Dream! It's MyGO!!!!!": 'BanG Dream!',
            'BanG Dream! Ave Mujica': 'BanG Dream!',
            'ポケットモンスター めざせポケモンマスター': 'ポケットモンスター',
            'ポケットモンスター リコとロイの旅立ち': 'ポケットモンスター',
            '呪術廻戦 懐玉・玉折／渋谷事変': '呪術廻戦',
            '呪術廻戦 死滅回游 前編': '呪術廻戦',
            'お隣の天使様にいつの間にか駄目人間にされていた件2': 'お隣の天使様にいつの間にか駄目人間にされていた件',
            '俺だけレベルアップな件 Season 2 -Arise from the Shadow-': '俺だけレベルアップな件'
        };

        function deriveSeriesKey(title) {
            if (!title) return '';
            if (SERIES_TITLE_OVERRIDES[title]) return SERIES_TITLE_OVERRIDES[title];
            let t = String(title).trim();
            t = t.replace(/^劇場版\s*/, '');
            t = t.replace(/[（(]\dクール目[）)]\s*$/, '');
            t = t.replace(/[（(]1期[）)]\s*$/, '');
            t = t.replace(/\s*[-―]ファーストキッスは終わらない-\s*$/, '');
            t = t.replace(/\s+\d+(st|nd|rd|th)\s+season\s*$/i, '');
            t = t.replace(/\s+season\s*\d+\s*$/i, '');
            t = t.replace(/\s+\d+期\s*$/, '');
            t = t.replace(/\s+第\d+期\s*$/, '');
            t = t.replace(/[Ⅰ-Ⅹ]+(?=\s*～)/, '');
            t = t.replace(/！！$/, '！');
            t = t.replace(/\s+\d+\s*$/, '');
            return t.trim();
        }

        // withMetrics（{anime, m} の配列）からシリーズグループを作る
        function buildSeriesGroups(withMetrics) {
            const parent = new Map();
            const find = x => {
                if (!parent.has(x)) parent.set(x, x);
                let root = x;
                while (parent.get(root) !== root) root = parent.get(root);
                let cur = x;
                while (parent.get(cur) !== cur) { const nxt = parent.get(cur); parent.set(cur, root); cur = nxt; }
                return root;
            };
            const union = (a, b) => {
                const ra = find(a), rb = find(b);
                if (ra !== rb) parent.set(ra, rb);
            };

            const keyOf = new Map();
            withMetrics.forEach(({ anime }) => keyOf.set(anime.id, deriveSeriesKey(anime.title)));
            const keyToIds = new Map();
            withMetrics.forEach(({ anime }) => {
                const k = keyOf.get(anime.id);
                if (!keyToIds.has(k)) keyToIds.set(k, []);
                keyToIds.get(k).push(anime.id);
            });
            keyToIds.forEach(ids => {
                for (let i = 1; i < ids.length; i++) union(ids[0], ids[i]);
            });
            // relations（続編／前作）でタイトル一致する作品同士を結ぶ
            const byTitle = new Map(withMetrics.map(({ anime }) => [anime.title, anime.id]));
            withMetrics.forEach(({ anime }) => {
                (anime.relations || []).forEach(rel => {
                    const targetId = byTitle.get(rel.title);
                    if (targetId) union(anime.id, targetId);
                });
            });

            const groups = new Map();
            withMetrics.forEach(item => {
                const root = find(item.anime.id);
                if (!groups.has(root)) groups.set(root, []);
                groups.get(root).push(item);
            });

            const result = [];
            groups.forEach(items => {
                if (items.length < 2) return;
                const sorted = [...items].sort((x, y) => {
                    const ya = parseInt(x.anime.broadcastYear, 10) || 9999;
                    const yb = parseInt(y.anime.broadcastYear, 10) || 9999;
                    if (ya !== yb) return ya - yb;
                    const wa = x.anime.watchedAt || '9999';
                    const wb = y.anime.watchedAt || '9999';
                    if (wa !== wb) return wa.localeCompare(wb);
                    return x.anime.title.localeCompare(y.anime.title, 'ja');
                });
                const scored = sorted.map(x => x.m.total100).filter(v => v !== null);
                const avgTotal = scored.length > 0 ? scored.reduce((s, v) => s + v, 0) / scored.length : null;
                const name = deriveSeriesKey(sorted[0].anime.title);
                result.push({ name, items: sorted, avgTotal, scoredCount: scored.length });
            });
            result.sort((a, b) => {
                const sa = a.avgTotal ?? -1;
                const sb = b.avgTotal ?? -1;
                if (sb !== sa) return sb - sa;
                return b.items.length - a.items.length;
            });
            return result;
        }

        function renderArchiveSeries(withMetrics, container, empty) {
            const groups = buildSeriesGroups(withMetrics);
            if (groups.length === 0) {
                empty.classList.remove('hidden');
                return;
            }
            empty.classList.add('hidden');
            document.getElementById('archiveResultCount').textContent =
                `シリーズ統合：${groups.length}シリーズ（2作品以上のグループのみ表示）`;

            const wrap = document.createElement('div');
            wrap.className = 'space-y-6';

            groups.forEach(g => {
                const sec = document.createElement('section');
                sec.className = 'space-y-3';
                const tierCls = getTierBadgeClass(g.avgTotal);
                const tierLabel = getTierLabel(g.avgTotal);
                const head = document.createElement('div');
                head.className = 'flex flex-wrap items-center gap-2 px-1';
                head.innerHTML = `
                    <h3 class="text-base sm:text-lg font-black">${escapeHtml(g.name)}</h3>
                    <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300">${g.items.length}作品</span>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${tierCls}">${escapeHtml(tierLabel)}</span>
                    <span class="text-xs text-slate-500 dark:text-slate-400">シリーズ平均総合：<strong class="text-slate-800 dark:text-slate-100">${g.avgTotal !== null ? g.avgTotal.toFixed(1) : '-'}</strong>/100${g.scoredCount > 0 && g.scoredCount < g.items.length ? `（採点済み${g.scoredCount}作品の平均）` : ''}</span>
                `;
                sec.appendChild(head);

                const list = document.createElement('div');
                list.className = 'space-y-2';
                g.items.forEach(({ anime, m }, idx) => {
                    const grad = getGradient(anime.title);
                    const hasImage = isValidHttpUrl(anime.imageUrl);
                    const row = document.createElement('article');
                    row.className = 'cine-card group bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 hover:border-amber-400/50 rounded-2xl p-3 flex items-center gap-3 cursor-pointer transition-all';
                    row.addEventListener('click', () => openAnimeDetail(anime.id, 'archive'));
                    row.innerHTML = `
                        <div class="shrink-0 w-8 text-center">
                            <span class="text-[10px] font-black text-slate-400">${idx + 1}</span>
                        </div>
                        <div class="w-11 aspect-[3/4] rounded-lg overflow-hidden bg-gradient-to-br ${grad} shrink-0">
                            ${hasImage ? `<img src="${escapeHtml(anime.imageUrl)}" alt="${escapeHtml(anime.title)}" loading="lazy" class="w-full h-full object-cover object-center" onerror="this.style.display='none'">` : ''}
                        </div>
                        <div class="flex-1 min-w-0">
                            <h4 class="text-sm font-extrabold truncate group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors">${escapeHtml(anime.title)}</h4>
                            <div class="flex flex-wrap items-center gap-x-3 text-[11px] text-slate-500 dark:text-slate-400">
                                <span>各話: <strong class="text-slate-700 dark:text-slate-200">${m.fifty !== null ? m.fifty.toFixed(1) : '-'}</strong>/50</span>
                                <span>${m.epCount}話記録</span>
                                ${anime.watchedAt ? `<span>${escapeHtml(formatWatchedAt(anime.watchedAt))} 視聴</span>` : ''}
                            </div>
                        </div>
                        <div class="shrink-0 text-right">
                            <span class="inline-block px-2.5 py-1 rounded-xl text-sm font-black ${m.total100 !== null ? 'gold-badge' : 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400'}">${m.total100 !== null ? m.total100.toFixed(1) : '未採点'}</span>
                        </div>
                    `;
                    list.appendChild(row);
                });
                sec.appendChild(list);
                wrap.appendChild(sec);
            });

            container.appendChild(wrap);
        }

        // 映画カレンダー：年ごとに12か月のマスを並べ、視聴した月のマスに映画ポスターを表示する
        function renderArchiveMovieCalendar(container, empty) {
            const movies = state.animes.filter(a => a.type === 'Movie');
            if (movies.length === 0) {
                empty.classList.remove('hidden');
                return;
            }
            empty.classList.add('hidden');
            document.getElementById('archiveResultCount').textContent =
                `映画カレンダー：全${movies.length}作品（視聴した月に表示）`;

            const byYearMonth = new Map(); // 'YYYY-M' -> [anime]
            const unset = [];
            let minYear = Infinity, maxYear = -Infinity;
            movies.forEach(a => {
                const p = parseWatchedAt(a.watchedAt);
                if (!p || !p.month) { unset.push(a); return; }
                const key = `${p.year}-${p.month}`;
                if (!byYearMonth.has(key)) byYearMonth.set(key, []);
                byYearMonth.get(key).push({ anime: a, day: p.day });
                minYear = Math.min(minYear, p.year);
                maxYear = Math.max(maxYear, p.year);
            });
            const now = new Date();
            maxYear = Math.max(maxYear, now.getFullYear());
            if (!isFinite(minYear)) minYear = maxYear;

            const posterHtml = ({ anime, day }) => {
                const grad = getGradient(anime.title);
                const hasImage = isValidHttpUrl(anime.imageUrl);
                return `
                    <button type="button" data-moviecal-id="${escapeHtml(anime.id)}" title="${escapeHtml(anime.title)}" class="group block w-full text-left">
                        <span class="relative block aspect-[3/4] rounded-lg overflow-hidden bg-gradient-to-br ${grad} ring-1 ring-black/5 dark:ring-white/10 group-hover:ring-amber-400/70 transition-all">
                            ${hasImage ? `<img src="${escapeHtml(anime.imageUrl)}" alt="${escapeHtml(anime.title)}" loading="lazy" class="absolute inset-0 w-full h-full object-cover object-center" onerror="this.style.display='none'">` : ''}
                            ${day ? `<span class="absolute top-1 left-1 px-1.5 py-0.5 rounded-md text-[10px] font-black bg-black/60 text-white">${day}日</span>` : ''}
                        </span>
                        <span class="mt-1 block text-[10px] leading-tight font-bold text-slate-600 dark:text-slate-300 line-clamp-2 group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors">${escapeHtml(anime.title)}</span>
                    </button>`;
            };

            const wrap = document.createElement('div');
            wrap.className = 'space-y-8';

            for (let year = maxYear; year >= minYear; year--) {
                const yearCount = [...byYearMonth.entries()]
                    .filter(([k]) => k.startsWith(`${year}-`))
                    .reduce((s, [, v]) => s + v.length, 0);
                const sec = document.createElement('section');
                sec.className = 'space-y-3';
                const cells = [];
                for (let month = 1; month <= 12; month++) {
                    const items = byYearMonth.get(`${year}-${month}`) || [];
                    const isCurrent = year === now.getFullYear() && month === now.getMonth() + 1;
                    cells.push(`
                        <div class="rounded-2xl border p-2 min-h-[7.5rem] ${isCurrent
                            ? 'border-amber-400/80 bg-amber-50/70 dark:bg-amber-400/10'
                            : items.length
                                ? 'border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/70'
                                : 'border-slate-100 dark:border-white/5 bg-slate-50/60 dark:bg-white/[0.02]'}">
                            <div class="flex items-center justify-between mb-1.5 px-0.5">
                                <span class="text-xs font-black ${items.length || isCurrent ? 'text-slate-800 dark:text-slate-100' : 'text-slate-300 dark:text-slate-600'}">${month}月</span>
                                ${items.length ? `<span class="text-[10px] font-bold text-slate-400">${items.length}本</span>` : ''}
                            </div>
                            ${items.length ? `<div class="grid ${items.length > 1 ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5">${items.map(posterHtml).join('')}</div>` : ''}
                        </div>`);
                }
                sec.innerHTML = `
                    <div class="flex items-center gap-2 px-1">
                        <h3 class="text-base sm:text-lg font-black">${year}年</h3>
                        <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300">${yearCount}本</span>
                    </div>
                    <div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">${cells.join('')}</div>`;
                wrap.appendChild(sec);
            }

            if (unset.length) {
                const sec = document.createElement('section');
                sec.className = 'space-y-3';
                sec.innerHTML = `
                    <div class="flex items-center gap-2 px-1">
                        <h3 class="text-base sm:text-lg font-black">視聴時期 未設定</h3>
                        <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300">${unset.length}本</span>
                    </div>
                    <div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                        ${unset.map(a => `<div class="rounded-2xl border border-dashed border-slate-200 dark:border-white/10 p-2">${posterHtml({ anime: a, day: null })}</div>`).join('')}
                    </div>`;
                wrap.appendChild(sec);
            }

            container.appendChild(wrap);
            container.querySelectorAll('[data-moviecal-id]').forEach(el => {
                el.addEventListener('click', () => openAnimeDetail(el.dataset.moviecalId, 'archive'));
            });
        }

        function renderArchiveRanking(withMetrics, container, empty) {
            if (withMetrics.length === 0) {
                empty.classList.remove('hidden');
                return;
            }
            empty.classList.add('hidden');

            const ranked = [...withMetrics].sort((a, b) => {
                const sa = a.m.total100 ?? -1;
                const sb = b.m.total100 ?? -1;
                if (sb !== sa) return sb - sa;
                const fa = a.m.fifty ?? -1;
                const fb = b.m.fifty ?? -1;
                if (fb !== fa) return fb - fa;
                return a.anime.title.localeCompare(b.anime.title, 'ja');
            });

            const scoredItems = ranked.filter(x => x.m.total100 !== null);
            const unscoredItems = ranked.filter(x => x.m.total100 === null);

            document.getElementById('archiveResultCount').textContent =
                `横田式 総合点ランキング：採点済み ${scoredItems.length}作品${unscoredItems.length > 0 ? `（未採点 ${unscoredItems.length}作品）` : ''}`;

            const buildRankRow = (item, rankNum) => {
                const { anime, m } = item;
                const hasImage = isValidHttpUrl(anime.imageUrl);
                const grad = getGradient(anime.title);
                const seasonLabel = getSeasonLabel(anime);
                const tierLabel = getTierLabel(m.total100);
                const tierCls = getTierBadgeClass(m.total100);

                let rankBadgeCls = 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300';
                let rankText = rankNum !== null ? `${rankNum}位` : '-';
                if (rankNum === 1) { rankBadgeCls = 'gold-badge'; rankText = '🥇 1位'; }
                else if (rankNum === 2) { rankBadgeCls = 'bg-slate-300 dark:bg-slate-200 text-slate-900'; rankText = '🥈 2位'; }
                else if (rankNum === 3) { rankBadgeCls = 'bg-amber-700/90 text-amber-100'; rankText = '🥉 3位'; }

                const row = document.createElement('article');
                row.className = 'cine-card group bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 hover:border-amber-400/50 rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 sm:gap-4 cursor-pointer transition-all';
                row.addEventListener('click', () => openAnimeDetail(anime.id, 'archive'));

                row.innerHTML = `
                    <div class="shrink-0 w-14 sm:w-16 text-center">
                        <span class="inline-block w-full py-1.5 px-1 rounded-xl text-xs font-black ${rankBadgeCls}">${rankText}</span>
                    </div>
                    <div class="w-12 sm:w-14 aspect-[3/4] rounded-xl overflow-hidden bg-gradient-to-br ${grad} shrink-0">
                        ${hasImage ? `<img src="${escapeHtml(anime.imageUrl)}" alt="${escapeHtml(anime.title)}" loading="lazy" class="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300" onerror="this.style.display='none'">` : ''}
                    </div>
                    <div class="flex-1 min-w-0 space-y-1">
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-black ${tierCls}">${escapeHtml(tierLabel)}</span>
                            ${seasonLabel ? `<span class="text-[10px] font-semibold text-slate-500 dark:text-slate-400">${escapeHtml(seasonLabel)}</span>` : ''}
                            ${anime.studio ? `<span class="hidden sm:inline text-[10px] text-indigo-400 font-semibold truncate max-w-[130px]">${escapeHtml(anime.studio)}</span>` : ''}
                        </div>
                        <h3 class="text-sm sm:text-base font-extrabold truncate group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors">${escapeHtml(anime.title)}</h3>
                        <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>各話: <strong class="text-slate-700 dark:text-slate-200">${m.fifty !== null ? m.fifty.toFixed(1) : '-'}</strong>/50</span>
                            <span>全体: <strong class="text-emerald-600 dark:text-emerald-400">${m.yokotaCalc.scored ? m.yokotaCalc.overall.toFixed(1) : '-'}</strong>/50</span>
                            <span class="hidden md:inline text-[10px] opacity-80">${m.yokotaCalc.scored ? `(S:${m.yokotaCalc.story.toFixed(1)} / Q:${m.yokotaCalc.quality.toFixed(1)} / C:${m.yokotaCalc.character.toFixed(1)})` : ''}</span>
                        </div>
                    </div>
                    <div class="shrink-0 text-right">
                        ${m.total100 !== null ? `
                            <div class="gold-badge px-3 py-1.5 rounded-xl text-center min-w-[74px]">
                                <div class="text-base sm:text-lg font-black leading-none">${m.total100.toFixed(1)}</div>
                                <div class="text-[9px] font-bold opacity-80 mt-0.5">/ 100</div>
                            </div>
                        ` : `
                            <span class="inline-block px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-white/5 text-[11px] font-bold text-slate-400">未採点</span>
                        `}
                    </div>
                `;
                return row;
            };

            if (scoredItems.length > 0) {
                const listWrap = document.createElement('div');
                listWrap.className = 'space-y-2.5';
                scoredItems.forEach((item, idx) => listWrap.appendChild(buildRankRow(item, idx + 1)));
                container.appendChild(listWrap);
            } else {
                const notice = document.createElement('div');
                notice.className = 'cine-card bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400';
                notice.textContent = 'この絞り込み条件に横田式17項目を採点済みの作品がありません。作品詳細の「横田式 17項目採点」から採点すると順位に反映されます。';
                container.appendChild(notice);
            }

            if (unscoredItems.length > 0) {
                const sec = document.createElement('section');
                sec.className = 'space-y-2.5 pt-2';
                sec.innerHTML = `<h3 class="text-xs font-extrabold text-slate-500 dark:text-slate-400 px-1">横田式17項目 未採点（${unscoredItems.length}作品）</h3>`;
                unscoredItems.forEach(item => sec.appendChild(buildRankRow(item, null)));
                container.appendChild(sec);
            }
        }

        function renderArchiveBestEpisodes(withMetrics, container, empty) {
            const godEntries = [];
            withMetrics.forEach(({ anime, m }) => {
                (anime.episodes || []).forEach(ep => {
                    if (isGodEpisode(ep, anime.scoreScale)) {
                        godEntries.push({ anime, m, ep });
                    }
                });
            });

            godEntries.sort((a, b) => {
                const sa = typeof a.ep.score === 'number' ? a.ep.score : -1;
                const sb = typeof b.ep.score === 'number' ? b.ep.score : -1;
                if (sb !== sa) return sb - sa;
                const ta = a.m.total100 ?? -1;
                const tb = b.m.total100 ?? -1;
                if (tb !== ta) return tb - ta;
                return (a.ep.num ?? parseEpNum(a.ep.label)) - (b.ep.num ?? parseEpNum(b.ep.label));
            });

            document.getElementById('archiveResultCount').textContent =
                `★神回（8点のみ）：${godEntries.length}話を表示中`;

            if (godEntries.length === 0) {
                empty.classList.remove('hidden');
                return;
            }
            empty.classList.add('hidden');

            const grid = document.createElement('div');
            grid.className = 'grid grid-cols-1 md:grid-cols-2 gap-4';

            godEntries.forEach(({ anime, m, ep }) => {
                const card = document.createElement('article');
                card.className = 'cine-card group bg-white dark:bg-slate-900/70 border border-amber-400/40 hover:border-amber-400 rounded-2xl p-4 sm:p-5 space-y-3 cursor-pointer transition-all';
                card.addEventListener('click', () => openAnimeDetail(anime.id, 'archive', ep.id));

                const tierLabel = getTierLabel(m.total100);
                const tierCls = getTierBadgeClass(m.total100);

                card.innerHTML = `
                    <div class="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-white/10">
                        <div class="min-w-0 space-y-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="px-2 py-0.5 rounded-full text-[10px] font-black gold-badge">★ 神回</span>
                                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${getScoreBadgeClass(ep.score)}">${typeof ep.score === 'number' ? `${ep.score}点` : '未採点'}</span>
                                ${m.total100 !== null ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-black ${tierCls}">${escapeHtml(tierLabel)}</span>` : ''}
                            </div>
                            <h3 class="text-sm sm:text-base font-extrabold group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors truncate">
                                ${escapeHtml(anime.title)} <span class="text-amber-500 dark:text-amber-400 ml-1">${escapeHtml(ep.label)}</span>
                            </h3>
                        </div>
                        <span class="shrink-0 text-xs font-bold text-amber-500 dark:text-amber-400">詳細 →</span>
                    </div>
                    ${ep.plot ? `<p class="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2"><strong class="text-brand-400 mr-1">要約:</strong>${escapeHtml(ep.plot)}</p>` : ''}
                    <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed line-clamp-3 whitespace-pre-wrap">${escapeHtml(ep.review)}</p>
                `;
                grid.appendChild(card);
            });

            container.appendChild(grid);
        }

        // 横田さんの各話点数のみを取得するヘルパー（他メンバーの点数は一切含めない）
        function getYokotaScoredEpisodes(anime) {
            return (anime.episodes || []).filter(ep =>
                (!ep.author || ep.author === '横田') &&
                typeof ep.score === 'number' &&
                !isNaN(ep.score)
            );
        }

        // 区分別の作品数・各話平均点（横田さんの点数ベース）を集計
        function buildCategoryStats(animes, keyExtractor, sortFn) {
            const map = new Map();
            animes.forEach(anime => {
                const rawKeys = keyExtractor(anime) || [];
                const uniqueKeys = [...new Set(rawKeys.map(k => String(k || '').trim()).filter(Boolean))];
                if (uniqueKeys.length === 0) return;

                const scoredEps = getYokotaScoredEpisodes(anime);
                const epSum = scoredEps.reduce((s, e) => s + (anime.scoreScale === 5 ? (e.score * 7) / 5 : anime.scoreScale === 50 ? (e.score * 7) / 50 : e.score), 0);
                const epCount = scoredEps.length;

                uniqueKeys.forEach(key => {
                    if (!map.has(key)) {
                        map.set(key, { key, workCount: 0, epSum: 0, epCount: 0, sortVal: 0 });
                    }
                    const entry = map.get(key);
                    entry.workCount += 1;
                    entry.epSum += epSum;
                    entry.epCount += epCount;
                    if (key === getSeasonLabel(anime)) {
                        entry.sortVal = Math.max(entry.sortVal, getSeasonSortKey(anime));
                    }
                });
            });

            const rows = [...map.values()].map(r => ({
                key: r.key,
                workCount: r.workCount,
                epCount: r.epCount,
                avg: r.epCount > 0 ? (r.epSum / r.epCount) : null,
                sortVal: r.sortVal
            }));

            rows.sort(sortFn);
            return rows;
        }

        // 区分別統計カードのHTML生成
        function renderStatCategoryCard(title, badgeText, rows) {
            const bodyHtml = rows.length === 0
                ? '<p class="text-xs text-slate-400 text-center py-8">データなし</p>'
                : `<div class="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    ${rows.map(r => {
                        const avgText = r.avg !== null ? `${r.avg.toFixed(2)}点` : 'データなし';
                        const pct = r.avg !== null ? Math.max(0, Math.min(100, (r.avg / 7) * 100)) : 0;
                        return `
                            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/5 space-y-1.5">
                                <div class="flex items-center justify-between gap-2 text-xs">
                                    <span class="font-bold text-slate-800 dark:text-slate-100 truncate">${escapeHtml(r.key)}</span>
                                    <div class="flex items-center gap-2 shrink-0">
                                        <span class="text-[11px] text-slate-500 dark:text-slate-400">${r.workCount}作品</span>
                                        <span class="px-2 py-0.5 rounded-lg text-[11px] font-extrabold ${r.avg !== null ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30' : 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400'}">${avgText}</span>
                                    </div>
                                </div>
                                ${r.avg !== null ? `
                                    <div class="flex items-center gap-2">
                                        <div class="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                            <div class="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500" style="width:${pct.toFixed(1)}%"></div>
                                        </div>
                                        <span class="text-[10px] text-slate-400 shrink-0">${r.epCount}話</span>
                                    </div>
                                ` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>`;

            return `
                <section class="cine-card bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
                    <div class="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-white/10">
                        <h3 class="text-sm sm:text-base font-extrabold">${escapeHtml(title)}</h3>
                        <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300">${escapeHtml(badgeText)}</span>
                    </div>
                    ${bodyHtml}
                </section>
            `;
        }

        // 統計ビュー全体の描画（アプリ内の全作品＆横田の点数のみを集計）
        function renderArchiveStats(container, empty) {
            const animes = state.animes || [];
            if (animes.length === 0) {
                empty.classList.remove('hidden');
                return;
            }
            empty.classList.add('hidden');

            // 全体サマリー（横田の各話点数のみ）
            let totalScoredEps = 0;
            let totalScoreSum = 0;
            const godCollection = [];

            animes.forEach(anime => {
                const yokotaEps = (anime.episodes || []).filter(ep => !ep.author || ep.author === '横田');
                yokotaEps.forEach(ep => {
                    if (typeof ep.score === 'number' && !isNaN(ep.score)) {
                        totalScoredEps += 1;
                        totalScoreSum += anime.scoreScale === 5 ? (ep.score * 7) / 5 : anime.scoreScale === 50 ? (ep.score * 7) / 50 : ep.score;
                    }
                    if (isGodEpisode(ep, anime.scoreScale)) {
                        godCollection.push({ anime, ep, m: calcAnimeMetrics(anime) });
                    }
                });
            });

            const overallEpAvg = totalScoredEps > 0 ? (totalScoreSum / totalScoredEps) : null;

            // 1. 年別（放送年）
            const yearRows = buildCategoryStats(
                animes,
                a => {
                    const y = parseInt(a.broadcastYear, 10);
                    return y ? [`${y}年`] : [];
                },
                (a, b) => (parseInt(b.key, 10) || 0) - (parseInt(a.key, 10) || 0)
            );

            // 2. クール別（放送年＋クールが揃っている作品のみ）
            const courOrder = { '冬': 1, '春': 2, '夏': 3, '秋': 4 };
            const courRows = buildCategoryStats(
                animes,
                a => {
                    const y = parseInt(a.broadcastYear, 10);
                    const c = (a.broadcastCour || '').trim();
                    return (y && courOrder[c]) ? [`${y}年${c}`] : [];
                },
                (a, b) => {
                    const ma = a.key.match(/^(\d{4})年([冬春夏秋])$/);
                    const mb = b.key.match(/^(\d{4})年([冬春夏秋])$/);
                    const va = ma ? parseInt(ma[1], 10) * 10 + courOrder[ma[2]] : 0;
                    const vb = mb ? parseInt(mb[1], 10) * 10 + courOrder[mb[2]] : 0;
                    return vb - va;
                }
            );

            // 3. ジャンル別（tags）
            const genreRows = buildCategoryStats(
                animes,
                a => Array.isArray(a.tags) ? a.tags : [],
                (a, b) => {
                    if (b.workCount !== a.workCount) return b.workCount - a.workCount;
                    return (b.avg ?? -1) - (a.avg ?? -1);
                }
            );

            // 4. 制作スタジオ別
            const studioRows = buildCategoryStats(
                animes,
                a => (a.studio && a.studio.trim()) ? [a.studio.trim()] : [],
                (a, b) => {
                    if (b.workCount !== a.workCount) return b.workCount - a.workCount;
                    return (b.avg ?? -1) - (a.avg ?? -1);
                }
            );

            // 神回コレクションの並び替え（点数降順 → 作品タイトル → 話数昇順）
            godCollection.sort((a, b) => {
                const sa = typeof a.ep.score === 'number' ? a.ep.score : -1;
                const sb = typeof b.ep.score === 'number' ? b.ep.score : -1;
                if (sb !== sa) return sb - sa;
                const ta = a.anime.title.localeCompare(b.anime.title, 'ja');
                if (ta !== 0) return ta;
                return (a.ep.num ?? parseEpNum(a.ep.label)) - (b.ep.num ?? parseEpNum(b.ep.label));
            });

            document.getElementById('archiveResultCount').textContent =
                `統計ビュー：全${animes.length}作品・横田の採点済み ${totalScoredEps}話を集計（他メンバーの点数は除外）`;

            // 全体サマリー＋4区分カードを描画
            const statsRoot = document.createElement('div');
            statsRoot.className = 'space-y-6';

            statsRoot.innerHTML = `
                <section class="cine-card bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 class="text-sm sm:text-base font-extrabold">横田の視聴統計（各話点数ベース）</h3>
                        <p class="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">アプリ内の全登録作品・横田本人の各話点数のみを集計しています</p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2 text-xs">
                        <span class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 font-bold">対象：${animes.length}作品</span>
                        <span class="px-3 py-1.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-bold">採点済み：${totalScoredEps}話</span>
                        <span class="px-3 py-1.5 rounded-xl gold-badge font-black">各話平均：${overallEpAvg !== null ? `${overallEpAvg.toFixed(2)}点` : 'データなし'}</span>
                    </div>
                </section>

                <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    ${renderStatCategoryCard('📅 年別（放送年）', yearRows.length > 0 ? `${yearRows.length}区分` : 'データなし', yearRows)}
                    ${renderStatCategoryCard('🌸 クール別（放送時期）', courRows.length > 0 ? `${courRows.length}区分` : 'データなし', courRows)}
                    ${renderStatCategoryCard('🏷️ ジャンル別（タグ）', genreRows.length > 0 ? `${genreRows.length}区分` : 'データなし', genreRows)}
                    ${renderStatCategoryCard('🎬 制作スタジオ別', studioRows.length > 0 ? `${studioRows.length}区分` : 'データなし', studioRows)}
                </div>
            `;

            // 神回コレクションセクション
            const godSection = document.createElement('section');
            godSection.className = 'cine-card bg-white dark:bg-slate-900/70 border border-amber-400/35 rounded-2xl p-4 sm:p-5 space-y-4';
            godSection.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-white/10">
                    <div class="flex items-center gap-2">
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-black gold-badge">★ 神回コレクション</span>
                        <h3 class="text-sm sm:text-base font-extrabold">点数が8点の話（横田のみ）</h3>
                    </div>
                    <span class="text-xs font-bold text-amber-500 dark:text-amber-400">${godCollection.length > 0 ? `全${godCollection.length}話` : 'データなし'}</span>
                </div>
            `;

            if (godCollection.length === 0) {
                const noGod = document.createElement('p');
                noGod.className = 'text-xs text-slate-400 text-center py-6';
                noGod.textContent = 'データなし';
                godSection.appendChild(noGod);
            } else {
                const godGrid = document.createElement('div');
                godGrid.className = 'grid grid-cols-1 md:grid-cols-2 gap-3.5';

                godCollection.forEach(({ anime, ep, m }) => {
                    const card = document.createElement('article');
                    card.className = 'group p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-amber-400/30 hover:border-amber-400 space-y-2 cursor-pointer transition-all';
                    card.addEventListener('click', () => openAnimeDetail(anime.id, 'archive', ep.id));

                    const seasonLabel = getSeasonLabel(anime);
                    card.innerHTML = `
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0 space-y-1">
                                <div class="flex flex-wrap items-center gap-1.5">
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-black gold-badge">★ 神回</span>
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${getScoreBadgeClass(ep.score)}">${typeof ep.score === 'number' ? `${ep.score}点` : '未採点'}</span>
                                    ${seasonLabel ? `<span class="text-[10px] text-slate-400">${escapeHtml(seasonLabel)}</span>` : ''}
                                    ${m.total100 !== null ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-black ${getTierBadgeClass(m.total100)}">${escapeHtml(getTierLabel(m.total100))}</span>` : ''}
                                </div>
                                <h4 class="text-sm font-extrabold truncate group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors">
                                    ${escapeHtml(anime.title)} <span class="text-amber-500 dark:text-amber-400 ml-1">${escapeHtml(ep.label)}</span>
                                </h4>
                            </div>
                            <span class="shrink-0 text-[11px] font-bold text-amber-500 dark:text-amber-400">詳細 →</span>
                        </div>
                        <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3 whitespace-pre-wrap">${escapeHtml(ep.review)}</p>
                    `;
                    godGrid.appendChild(card);
                });

                godSection.appendChild(godGrid);
            }

            statsRoot.appendChild(godSection);
            container.appendChild(statsRoot);
        }

        function createArchiveCard(anime, m) {
            const card = document.createElement('article');
            card.className = 'cine-card group bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm hover:shadow-2xl hover:border-amber-400/50 transition-all duration-200 flex flex-col cursor-pointer';
            card.addEventListener('click', () => openAnimeDetail(anime.id, 'archive'));

            const grad = getGradient(anime.title);
            const hasImage = isValidHttpUrl(anime.imageUrl);
            const hasOfficial = isValidHttpUrl(anime.officialUrl);
            const seasonLabel = getSeasonLabel(anime);
            const watchedLabel = formatWatchedAt(anime.watchedAt);
            const allTags = getAnimeAllTags(anime);

            const statusMap = {
                watching: '<span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-brand-600 text-white">視聴中</span>',
                completed: '',
                plan: '<span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500 text-slate-950">視聴予定</span>',
                on_hold: '<span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-600 text-white">一時中断</span>',
                dropped: '<span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-600 text-white">視聴中止</span>'
            };

            const scoreHtml = m.total100 !== null
                ? `<div class="gold-badge inline-flex items-baseline gap-1 px-2.5 py-0.5 rounded-xl">
                       <span class="text-base font-black">${m.total100.toFixed(1)}</span>
                       <span class="text-[10px] font-bold opacity-80">/ 100</span>
                   </div>`
                : (m.fifty !== null
                    ? `<span class="text-xs font-bold text-amber-400">各話 ${m.fifty.toFixed(1)}/50</span>`
                    : `<span class="text-xs text-slate-400">未採点</span>`);

            const preview = anime.summary || (anime.episodes.length > 0 ? `${anime.episodes[anime.episodes.length - 1].label}: ${anime.episodes[anime.episodes.length - 1].review}` : 'まだ感想がありません');

            card.innerHTML = `
                <div class="relative ${hasImage ? 'h-44' : 'h-28'} bg-gradient-to-br ${grad} p-4 flex flex-col justify-between overflow-hidden">
                    ${hasImage ? `
                        <img src="${escapeHtml(anime.imageUrl)}" alt="${escapeHtml(anime.title)}" loading="lazy" class="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300" onerror="this.style.display='none'">
                        <div class="absolute inset-0 bg-gradient-to-t from-[#0B0F19]/95 via-[#0B0F19]/35 to-[#0B0F19]/25 pointer-events-none"></div>
                    ` : ''}
                    <div class="relative z-10 flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5 min-w-0">
                            ${statusMap[anime.status] || ''}
                            <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-black/45 text-white backdrop-blur-sm truncate">${escapeHtml(seasonLabel || anime.source)}</span>
                        </div>
                        <span class="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white/20 text-white backdrop-blur-sm shrink-0">${anime.type === 'Movie' ? '映画' : `${m.epCount}話`}</span>
                    </div>
                    <h3 class="relative z-10 text-base sm:text-lg font-extrabold text-white line-clamp-2 drop-shadow">${escapeHtml(anime.title)}</h3>
                </div>
                <div class="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div class="space-y-2.5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            ${scoreHtml}
                            <div class="flex items-center gap-1.5">
                                ${anime.studio ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-400 truncate max-w-[115px]">${escapeHtml(anime.studio)}</span>` : ''}
                                ${m.total100 !== null ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-black ${getTierBadgeClass(m.total100)}">${getTierLabel(m.total100)}</span>` : ''}
                            </div>
                        </div>
                        <div class="flex flex-wrap gap-1">
                            ${allTags.slice(0, 4).map(t => `<span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300">#${escapeHtml(t)}</span>`).join('')}
                        </div>
                        <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">${escapeHtml(preview)}</p>
                    </div>
                    <div class="pt-2.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-2 text-xs">
                        <span class="text-slate-500 dark:text-slate-400 truncate">${watchedLabel ? `視聴：${escapeHtml(watchedLabel)}` : '視聴時期：未設定'}</span>
                        <div class="flex items-center gap-2.5 shrink-0">
                            ${hasOfficial ? `<a href="${escapeHtml(anime.officialUrl)}" target="_blank" rel="noopener noreferrer" class="official-card-link text-slate-400 hover:text-amber-400 font-bold">公式 ↗</a>` : ''}
                            <span class="font-bold text-amber-500 dark:text-amber-400">詳細 →</span>
                        </div>
                    </div>
                </div>
            `;
            const link = card.querySelector('.official-card-link');
            if (link) link.addEventListener('click', e => e.stopPropagation());
            return card;
        }

        /**
         * ============================================================
         * TAB 4: サジェスト＆採点DNA分析ビュー
         * ============================================================
         */
        function renderSuggestView() {
            // 1. 採点DNA（STORY / QUALITY / CHARACTER 達成率）
            const scoredList = state.animes.map(a => calcYokotaScores(a.yokota, a)).filter(y => y.scored);
            const dnaBars = document.getElementById('dnaBars');
            const dnaBadge = document.getElementById('dnaTypeBadge');
            const dnaSummary = document.getElementById('dnaSummaryText');

            if (scoredList.length > 0) {
                const avgStory = scoredList.reduce((s, y) => s + y.story, 0) / scoredList.length;
                const avgQual = scoredList.reduce((s, y) => s + y.quality, 0) / scoredList.length;
                const avgChara = scoredList.reduce((s, y) => s + y.character, 0) / scoredList.length;

                const axes = [
                    { name: 'STORY（脚本・構造）', val: avgStory, max: 20, pct: (avgStory / 20) * 100, grad: 'from-indigo-500 to-purple-500', label: '脚本・テーマ重視派' },
                    { name: 'QUALITY（作画・演出・音）', val: avgQual, max: 15, pct: (avgQual / 15) * 100, grad: 'from-amber-400 to-orange-500', label: '映像・演出重視派' },
                    { name: 'CHARACTER（人物・関係性）', val: avgChara, max: 15, pct: (avgChara / 15) * 100, grad: 'from-emerald-400 to-teal-500', label: 'キャラクター重視派' }
                ];
                const topAxis = [...axes].sort((a, b) => b.pct - a.pct)[0];
                dnaBadge.textContent = topAxis.label;
                dnaSummary.textContent = `採点済み ${scoredList.length}作品の平均傾向から、あなたは「${topAxis.name}」の達成率が最も高い（${topAxis.pct.toFixed(0)}%）${topAxis.label}です。`;

                dnaBars.innerHTML = axes.map(ax => `
                    <div class="space-y-1">
                        <div class="flex justify-between text-xs font-bold">
                            <span>${ax.name}</span>
                            <span class="text-amber-500 dark:text-amber-400">${ax.val.toFixed(1)} / ${ax.max} (${ax.pct.toFixed(0)}%)</span>
                        </div>
                        <div class="w-full h-2.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                            <div class="h-full rounded-full bg-gradient-to-r ${ax.grad}" style="width:${Math.min(100, ax.pct).toFixed(1)}%"></div>
                        </div>
                    </div>
                `).join('');
            } else {
                dnaBadge.textContent = 'データ不足';
                dnaSummary.textContent = '横田式17項目採点を1作品以上行うと、あなたの採点DNAがここに表示されます。';
                dnaBars.innerHTML = '';
            }

            // 2. 高評価タグ・スタジオ・年代集計
            const tagMap = new Map(), studioMap = new Map(), eraMap = new Map();
            state.animes.forEach(a => {
                const m = calcAnimeMetrics(a);
                const score = m.total100 !== null ? m.total100 : (m.fifty !== null ? m.fifty * 2 : null);
                if (score === null) return;
                (a.tags || []).forEach(t => {
                    if (!tagMap.has(t)) tagMap.set(t, { sum: 0, count: 0 });
                    tagMap.get(t).sum += score; tagMap.get(t).count++;
                });
                if (a.studio) {
                    if (!studioMap.has(a.studio)) studioMap.set(a.studio, { sum: 0, count: 0 });
                    studioMap.get(a.studio).sum += score; studioMap.get(a.studio).count++;
                }
                const y = parseInt(a.broadcastYear, 10);
                if (y) {
                    const era = `${Math.floor(y / 5) * 5}〜${Math.floor(y / 5) * 5 + 4}年`;
                    if (!eraMap.has(era)) eraMap.set(era, { sum: 0, count: 0 });
                    eraMap.get(era).sum += score; eraMap.get(era).count++;
                }
            });

            const topTags = [...tagMap.entries()].map(([k, v]) => ({ k, avg: v.sum / v.count, c: v.count })).sort((a, b) => b.avg - a.avg).slice(0, 6);
            document.getElementById('suggestTopTags').innerHTML = topTags.length
                ? topTags.map(t => `<span class="px-2.5 py-1 rounded-xl bg-brand-500/15 text-brand-600 dark:text-brand-300 text-xs font-bold">#${escapeHtml(t.k)} <span class="opacity-75">${t.avg.toFixed(1)}点</span></span>`).join('')
                : '<span class="text-xs text-slate-400">集計データなし</span>';

            const topStudios = [...studioMap.entries()].map(([k, v]) => ({ k, avg: v.sum / v.count, c: v.count })).sort((a, b) => b.avg - a.avg).slice(0, 5);
            document.getElementById('suggestTopStudios').innerHTML = topStudios.length
                ? topStudios.map(s => `<span class="px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold">${escapeHtml(s.k)} <span class="opacity-75">${s.avg.toFixed(1)}点</span></span>`).join('')
                : '<span class="text-xs text-slate-400">スタジオ情報が登録されると集計されます</span>';

            const eras = [...eraMap.entries()].map(([k, v]) => ({ k, avg: v.sum / v.count, c: v.count })).sort((a, b) => b.k.localeCompare(a.k)).slice(0, 4);
            document.getElementById('suggestEraStats').innerHTML = eras.length
                ? eras.map(e => `
                    <div class="flex items-center justify-between text-xs">
                        <span class="font-semibold text-slate-500 dark:text-slate-400">${escapeHtml(e.k)} (${e.c}作)</span>
                        <span class="font-extrabold text-amber-500 dark:text-amber-400">平均 ${e.avg.toFixed(1)}点</span>
                    </div>
                `).join('')
                : '<span class="text-xs text-slate-400">集計データなし</span>';

            // 3. 視聴予定リスト
            const plans = state.animes.filter(a => a.status === 'plan');
            document.getElementById('planCountBadge').textContent = `${plans.length}作品`;
            const planContainer = document.getElementById('planListContainer');
            const planEmpty = document.getElementById('planEmptyMsg');
            planContainer.innerHTML = '';
            planEmpty.classList.toggle('hidden', plans.length > 0);

            plans.forEach(anime => {
                const div = document.createElement('div');
                div.className = 'flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10';
                div.innerHTML = `
                    <div class="w-12 aspect-[3/4] rounded-xl overflow-hidden bg-slate-800 shrink-0 cursor-pointer plan-open">
                        ${isValidHttpUrl(anime.imageUrl) ? `<img src="${escapeHtml(anime.imageUrl)}" loading="lazy" decoding="async" class="w-full h-full object-cover object-center">` : `<div class="w-full h-full bg-gradient-to-br ${getGradient(anime.title)}"></div>`}
                    </div>
                    <div class="flex-1 min-w-0 space-y-1">
                        <p class="text-xs sm:text-sm font-extrabold truncate cursor-pointer plan-open">${escapeHtml(anime.title)}</p>
                        <p class="text-[11px] text-slate-400 truncate">${escapeHtml(getSeasonLabel(anime) || anime.studio || '視聴予定')}</p>
                        <button type="button" class="promote-btn px-3 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold transition-colors">▶ 視聴中へ昇格</button>
                    </div>
                `;
                div.querySelectorAll('.plan-open').forEach(el => el.addEventListener('click', () => openAnimeDetail(anime.id, 'suggest')));
                div.querySelector('.promote-btn').addEventListener('click', () => {
                    anime.status = 'watching';
                    saveData();
                    renderSuggestView();
                    updateNavBadges();
                    showToast(`「${anime.title}」を視聴中に移動しました`);
                });
                planContainer.appendChild(div);
            });

            // 4. おすすめリスト描画
            renderRecommendGrid();
        }

        function renderRecommendGrid() {
            const grid = document.getElementById('recommendGrid');
            const reasonText = document.getElementById('recommendReasonText');
            const profile = getYokotaTasteProfile();

            if (reasonText) {
                const basisTitles = profile.topWorks.map(w => `「${w.title}」`).join('・');
                reasonText.textContent = basisTitles
                    ? `横田の高評価作品（${basisTitles} など）のタグ・ジャンル・制作スタジオ傾向から未視聴候補を表示（閲覧のみで登録は行いません）`
                    : '横田の高評価作品のタグ・ジャンル・制作スタジオ傾向から未視聴候補を表示します（閲覧のみで登録は行いません）';
            }

            grid.innerHTML = '';
            if (state.recommendations.length === 0) {
                grid.innerHTML = '<p class="col-span-full text-xs text-slate-400 text-center py-6">「おすすめを取得 / 更新」ボタンを押すと、高評価作品の関連作・同スタジオ・同ジャンルから未視聴のおすすめ候補をAniListより取得します（登録は行いません）。</p>';
                return;
            }

            // 表示直前にも視聴済み・視聴中・視聴予定など登録済み作品を確実に除外
            const existingNormList = state.animes.map(a => normalizeTitleForMatch(a.title));
            const filteredRecs = state.recommendations.filter(rec => !isAnimeAlreadyRegistered(rec.title, existingNormList));

            if (filteredRecs.length === 0) {
                grid.innerHTML = '<p class="col-span-full text-xs text-slate-400 text-center py-6">未視聴・未登録のおすすめ候補が見つかりませんでした。「おすすめを取得 / 更新」を再度お試しください。</p>';
                return;
            }

            filteredRecs.forEach(rec => {
                const card = document.createElement('div');
                card.className = 'flex gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10';
                const infoUrl = isValidHttpUrl(rec.officialUrl) ? rec.officialUrl : (isValidHttpUrl(rec.siteUrl) ? rec.siteUrl : '');
                const infoLabel = isValidHttpUrl(rec.officialUrl) ? '公式サイトを見る ↗' : 'AniListで詳細を見る ↗';

                card.innerHTML = `
                    <div class="w-16 aspect-[3/4] rounded-xl overflow-hidden bg-slate-800 shrink-0">
                        ${rec.imageUrl ? `<img src="${escapeHtml(rec.imageUrl)}" alt="${escapeHtml(rec.title)}" loading="lazy" class="w-full h-full object-cover object-center" onerror="this.style.display='none'">` : ''}
                    </div>
                    <div class="flex-1 min-w-0 flex flex-col justify-between gap-2">
                        <div class="space-y-1">
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="px-2 py-0.5 rounded-full text-[10px] font-black gold-badge">${escapeHtml(rec.badgeLabel || 'おすすめ')}</span>
                                ${typeof rec.averageScore === 'number' ? `<span class="text-[10px] font-bold text-slate-400">AniList ${rec.averageScore}%</span>` : ''}
                            </div>
                            <h4 class="text-xs sm:text-sm font-extrabold line-clamp-2">${escapeHtml(rec.title)}</h4>
                            <p class="text-[11px] text-slate-400 truncate">${rec.seasonYear ? `${rec.seasonYear}年${rec.broadcastCour}` : ''}${rec.studio ? ` ・ ${escapeHtml(rec.studio)}` : ''}</p>
                            <p class="text-[11px] font-semibold text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2 py-1 leading-snug">
                                💡 ${escapeHtml(rec.reason || 'あなたの高評価傾向に一致')}
                            </p>
                            <div class="flex flex-wrap gap-1 pt-0.5">
                                ${(rec.genres || []).slice(0, 3).map(g => `<span class="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 text-[10px] text-slate-500 dark:text-slate-400">#${escapeHtml(g)}</span>`).join('')}
                            </div>
                        </div>
                        ${infoUrl ? `
                            <a href="${escapeHtml(infoUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center w-full py-1.5 rounded-xl bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300/80 dark:hover:bg-white/20 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-colors">
                                ${infoLabel}
                            </a>
                        ` : ''}
                    </div>
                `;
                grid.appendChild(card);
            });
        }

        /**
         * ============================================================
         * 作品詳細ビュー描画（ヒーロー・3軸レーダー・折れ線グラフ）
         * ============================================================
         */
        function renderDetailView() {
            const anime = state.animes.find(a => a.id === state.currentAnimeId);
            if (!anime) { switchMainTab('archive'); return; }
            const m = calcAnimeMetrics(anime);

            document.getElementById('detailStatusSelect').value = anime.status;
            document.getElementById('detailTitle').textContent = anime.title;
            document.getElementById('detailSourceBadge').textContent = anime.source || 'ローカル';
            document.getElementById('detailTypeBadge').textContent = anime.type === 'Movie' ? '映画' : (anime.totalEpisodes ? `全${anime.totalEpisodes}話` : 'TVアニメ');

            const seasonLabel = getSeasonLabel(anime);
            const seasonBadge = document.getElementById('detailSeasonBadge');
            seasonBadge.textContent = seasonLabel;
            seasonBadge.classList.toggle('hidden', !seasonLabel);

            const studioBadge = document.getElementById('detailStudioBadge');
            studioBadge.textContent = anime.studio || '';
            studioBadge.classList.toggle('hidden', !anime.studio);

            const watchedLabel = formatWatchedAt(anime.watchedAt);
            document.getElementById('detailWatchedBadge').textContent = watchedLabel ? `視聴：${watchedLabel}` : '視聴時期：未設定';

            // ヒーロー背景＆ポスター表示
            const heroBanner = document.getElementById('detailHeroBanner');
            const bgImg = document.getElementById('detailHeroBgImg');
            const overlay = document.getElementById('detailHeroOverlay');
            const posterWrap = document.getElementById('detailPosterWrap');
            const posterImg = document.getElementById('detailPosterImg');
            heroBanner.className = `relative overflow-hidden p-5 sm:p-8 bg-gradient-to-r ${getGradient(anime.title)} text-white`;

            if (isValidHttpUrl(anime.imageUrl)) {
                const hasBanner = isValidHttpUrl(anime.bannerImage);
                bgImg.src = hasBanner ? anime.bannerImage : anime.imageUrl;
                bgImg.style.objectPosition = hasBanner ? 'center' : 'center 25%';
                // バナーは横長前提の画なので、ぼかしを外して見えるようにする（ポスター流用時は従来どおりぼかす）
                // ※クラス切替に頼らずインラインスタイルで確実に適用する
                bgImg.style.filter = hasBanner ? 'none' : 'blur(12px)';
                bgImg.style.opacity = hasBanner ? '1' : '0.45';
                bgImg.style.transform = hasBanner ? 'none' : 'scale(1.05)';
                overlay.style.background = hasBanner
                    ? 'linear-gradient(to right, rgba(11,15,25,0.72), rgba(11,15,25,0.45), rgba(11,15,25,0.25))'
                    : '';
                bgImg.classList.remove('hidden');
                overlay.classList.remove('hidden');
                posterImg.src = anime.imageUrl;
                posterWrap.classList.remove('hidden');
            } else {
                bgImg.classList.add('hidden');
                overlay.classList.add('hidden');
                posterWrap.classList.add('hidden');
            }

            // 他メンバー感想ワンクリックボタン表示制御（サブ位置づけ）
            const otherBtn = document.getElementById('openOtherReviewsBtn');
            const otherList = anime.otherReviews || [];
            if (otherList.length > 0) {
                const names = otherList.map(r => r.reviewer).join('・');
                otherBtn.textContent = `他メンバーの感想（${names}）`;
                otherBtn.classList.remove('hidden');
            } else {
                otherBtn.classList.add('hidden');
            }

            // タグ＆関連シリーズ
            document.getElementById('detailTagsList').innerHTML = getAnimeAllTags(anime)
                .map(t => `<span class="px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-sm text-[11px] font-bold">#${escapeHtml(t)}</span>`).join('');

            const relWrap = document.getElementById('detailRelationsWrap');
            if (anime.relations && anime.relations.length > 0) {
                relWrap.classList.remove('hidden');
                relWrap.innerHTML = '<span class="text-white/60 font-bold mr-1">関連:</span>' +
                    anime.relations.map(r => `<span class="px-2 py-0.5 rounded-md bg-black/40 border border-white/15 text-white/90">${escapeHtml(r.relationType)}: ${escapeHtml(r.title)}</span>`).join('');
            } else {
                relWrap.classList.add('hidden');
            }

            // 公式ページリンク
            const officialLink = document.getElementById('detailOfficialLink');
            const searchOfficialLink = document.getElementById('detailSearchOfficialLink');
            if (isValidHttpUrl(anime.officialUrl)) {
                officialLink.href = anime.officialUrl;
                officialLink.classList.remove('hidden');
                searchOfficialLink.classList.add('hidden');
            } else {
                officialLink.classList.add('hidden');
                searchOfficialLink.href = `https://www.google.com/search?q=${encodeURIComponent(anime.title + ' アニメ 公式')}`;
                searchOfficialLink.classList.remove('hidden');
            }

            // スコア表示（総合 /100・各話 /50・全体 /50）＆ 3軸SVGレーダーチャート
            document.getElementById('detailTotal100').textContent = m.total100 !== null ? m.total100.toFixed(1) : '-';
            document.getElementById('detailTierBadge').textContent = getTierLabel(m.total100);
            const slideScoreEl = document.getElementById('detailSlideScoreBadge');
            if (slideScoreEl) {
                if (typeof anime.slideScore === 'number' || anime.slideTier) {
                    const scTxt = typeof anime.slideScore === 'number' ? anime.slideScore.toFixed(2) : '-';
                    const trTxt = anime.slideTier ? ` / ${anime.slideTier}` : '';
                    slideScoreEl.textContent = `スライド記録: ${scTxt}${trTxt}`;
                    slideScoreEl.classList.remove('hidden');
                } else {
                    slideScoreEl.classList.add('hidden');
                }
            }
            const scoreNoteEl = document.getElementById('detailScoreNoteBadge');
            if (scoreNoteEl) {
                const notes = [];
                if (m.isManual) notes.push('総合点は直接入力');
                if (m.scoreScale === 5) notes.push('旧5点方式（7点換算）');
                if (m.scoreScale === 50) notes.push('映画（50点満点）');
                if (notes.length > 0) {
                    scoreNoteEl.textContent = notes.join('・');
                    scoreNoteEl.classList.remove('hidden');
                } else {
                    scoreNoteEl.classList.add('hidden');
                }
            }
            document.getElementById('heroEp50').innerHTML = `${m.fifty !== null ? m.fifty.toFixed(1) : '-'}<span class="opacity-60">/50</span>`;
            document.getElementById('heroOverall50').innerHTML = `${m.yokotaCalc.scored ? m.yokotaCalc.overall.toFixed(1) : '-'}<span class="opacity-60">/50</span>`;
            renderHeroRadarChart(m.yokotaCalc);

            // 折れ線グラフ（★神回＆3話ライン付き）
            renderEpisodeLineChart(anime);

            // サブタブ更新
            updateDetailSubTabs();
            renderEpisodesList(anime);
            renderSummaryTab(anime);
            renderYokotaDetailTab(anime, m.yokotaCalc);
        }

        function renderHeroRadarChart(yokotaCalc) {
            const wrap = document.getElementById('heroRadarWrap');
            const cx = 72, cy = 74, r = 46;
            const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
            const labels = ['STORY', 'QUALITY', 'CHARA'];
            const ratios = yokotaCalc && yokotaCalc.scored
                ? [
                    Math.max(0.08, Math.min(1, yokotaCalc.story / 20)),
                    Math.max(0.08, Math.min(1, yokotaCalc.quality / 15)),
                    Math.max(0.08, Math.min(1, yokotaCalc.character / 15))
                ]
                : [0.15, 0.15, 0.15];

            const poly = s => angles.map(a => `${(cx + r * s * Math.cos(a)).toFixed(1)},${(cy + r * s * Math.sin(a)).toFixed(1)}`).join(' ');
            const dataPts = angles.map((a, i) => `${(cx + r * ratios[i] * Math.cos(a)).toFixed(1)},${(cy + r * ratios[i] * Math.sin(a)).toFixed(1)}`).join(' ');

            wrap.innerHTML = `
                <svg viewBox="0 0 144 144" class="w-full h-full overflow-visible">
                    <polygon points="${poly(1)}" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>
                    <polygon points="${poly(0.66)}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
                    <polygon points="${poly(0.33)}" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="1"/>
                    ${angles.map(a => `<line x1="${cx}" y1="${cy}" x2="${(cx + r * Math.cos(a)).toFixed(1)}" y2="${(cy + r * Math.sin(a)).toFixed(1)}" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>`).join('')}
                    <polygon points="${dataPts}" fill="${yokotaCalc && yokotaCalc.scored ? 'rgba(251,191,36,0.36)' : 'rgba(148,163,184,0.2)'}" stroke="${yokotaCalc && yokotaCalc.scored ? '#fbbf24' : '#94a3b8'}" stroke-width="2" stroke-linejoin="round"/>
                    ${angles.map((a, i) => `<text x="${(cx + (r + 16) * Math.cos(a)).toFixed(1)}" y="${(cy + (r + 14) * Math.sin(a) + 3).toFixed(1)}" text-anchor="middle" fill="rgba(255,255,255,0.88)" font-size="9" font-weight="800">${labels[i]}</text>`).join('')}
                </svg>
            `;
        }

        function renderEpisodeLineChart(anime) {
            const scoredEps = [...(anime.episodes || [])]
                .filter(e => typeof e.score === 'number')
                .sort((a, b) => (a.num ?? parseEpNum(a.label)) - (b.num ?? parseEpNum(b.label)));
            const wrap = document.getElementById('scoreChartWrapper');
            const container = document.getElementById('scoreChartBars');

            if (scoredEps.length < 2) {
                wrap.classList.add('hidden');
                return;
            }
            wrap.classList.remove('hidden');

            const stepX = 50, padL = 28, padR = 24, padT = 26, padB = 26, h = 140;
            const plotH = h - padT - padB;
            const w = Math.max(340, padL + padR + (scoredEps.length - 1) * stepX);

            const pts = scoredEps.map((ep, idx) => ({
                ep,
                x: padL + idx * stepX,
                y: padT + plotH - ((Math.max(1, Math.min(8, ep.score)) - 1) / 7) * plotH
            }));

            const linePts = pts.map(p => `${p.x},${p.y}`).join(' ');
            const areaPts = `${pts[0].x},${padT + plotH} ${linePts} ${pts[pts.length - 1].x},${padT + plotH}`;

            // 3話ライン
            const ep3 = pts.find(p => Math.floor(p.ep.num ?? parseEpNum(p.ep.label)) === 3) || (pts.length >= 3 ? pts[2] : null);
            const ep3Svg = ep3 ? `
                <line x1="${ep3.x}" y1="${padT - 6}" x2="${ep3.x}" y2="${padT + plotH}" stroke="#fbbf24" stroke-opacity="0.8" stroke-width="1.5" stroke-dasharray="4 3"/>
                <text x="${ep3.x}" y="${padT - 11}" text-anchor="middle" fill="#fbbf24" font-size="9" font-weight="800">3話ライン</text>
            ` : '';

            const gridSvg = [8, 6, 4, 2].map(sc => {
                const gy = padT + plotH - ((sc - 1) / 7) * plotH;
                return `<line x1="${padL}" y1="${gy}" x2="${w - padR}" y2="${gy}" stroke="currentColor" stroke-opacity="0.12" stroke-width="1"/>
                        <text x="8" y="${gy + 3}" fill="currentColor" opacity="0.45" font-size="9">${sc}</text>`;
            }).join('');

            const dotsSvg = pts.map(p => {
                const fill = p.ep.score >= 7 ? '#fbbf24' : (p.ep.score >= 5 ? '#818cf8' : '#f43f5e');
                const isGod = isGodEpisode(p.ep, anime.scoreScale);
                return `
                    <g class="chart-ep-pt cursor-pointer" data-ep-id="${escapeHtml(p.ep.id)}">
                        <circle cx="${p.x}" cy="${p.y}" r="${isGod ? 6 : 4.5}" fill="${fill}" stroke="#0B0F19" stroke-width="2"/>
                        ${isGod
                            ? `<text x="${p.x}" y="${p.y - 10}" text-anchor="middle" fill="#fbbf24" font-size="13">★</text>`
                            : `<text x="${p.x}" y="${p.y - 8}" text-anchor="middle" fill="currentColor" opacity="0.75" font-size="9" font-weight="700">${p.ep.score}</text>`}
                        <text x="${p.x}" y="${h - 6}" text-anchor="middle" fill="currentColor" opacity="0.55" font-size="9">${escapeHtml(p.ep.label.replace('話', ''))}</text>
                    </g>
                `;
            }).join('');

            container.innerHTML = `
                <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="text-slate-600 dark:text-slate-300 select-none">
                    <defs>
                        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stop-color="#818cf8" stop-opacity="0.35"/>
                            <stop offset="100%" stop-color="#818cf8" stop-opacity="0.0"/>
                        </linearGradient>
                    </defs>
                    ${gridSvg}
                    ${ep3Svg}
                    <polygon points="${areaPts}" fill="url(#areaGrad)"/>
                    <polyline points="${linePts}" fill="none" stroke="#818cf8" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
                    ${dotsSvg}
                </svg>
            `;

            container.querySelectorAll('.chart-ep-pt').forEach(node => {
                node.addEventListener('click', () => {
                    state.detailTab = 'episodes';
                    updateDetailSubTabs();
                    const el = document.getElementById(`ep-card-${node.dataset.epId}`);
                    if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        el.classList.add('ring-2', 'ring-amber-400');
                        setTimeout(() => el.classList.remove('ring-2', 'ring-amber-400'), 1400);
                    }
                });
            });
        }

        function updateDetailSubTabs() {
            document.querySelectorAll('.detail-tab-btn').forEach(btn => {
                const active = btn.dataset.detailTab === state.detailTab;
                btn.className = `detail-tab-btn px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                    active ? 'gold-badge' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`;
            });
            document.getElementById('detailPanelEpisodes').classList.toggle('hidden', state.detailTab !== 'episodes');
            document.getElementById('detailPanelSummary').classList.toggle('hidden', state.detailTab !== 'summary');
            document.getElementById('detailPanelYokota').classList.toggle('hidden', state.detailTab !== 'yokota');
        }

        function renderEpisodesList(anime) {
            // 著者1タップ切替バーを描画（基本は横田、他メンバーがいれば1タップで切替）
            const switcher = document.getElementById('epAuthorSwitcher');
            const otherWithEps = (anime.otherReviews || []).filter(r => Array.isArray(r.episodes) && r.episodes.length > 0);
            const validAuthors = ['横田', ...otherWithEps.map(r => r.reviewer)];
            if (!validAuthors.includes(state.activeEpAuthor)) {
                state.activeEpAuthor = '横田';
            }

            if (switcher) {
                if (otherWithEps.length > 0) {
                    switcher.classList.remove('hidden');
                    switcher.innerHTML = '';
                    validAuthors.forEach(authorName => {
                        const isSelf = authorName === '横田';
                        const count = isSelf
                            ? (anime.episodes || []).length
                            : ((otherWithEps.find(r => r.reviewer === authorName) || {}).episodes || []).length;
                        const active = state.activeEpAuthor === authorName;
                        const btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = `px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                            active
                                ? (isSelf ? 'gold-badge' : 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25')
                                : 'bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 hover:border-amber-400/50'
                        }`;
                        btn.textContent = `${authorName}${isSelf ? '（自分）' : ''} (${count}話)`;
                        btn.addEventListener('click', () => {
                            state.activeEpAuthor = authorName;
                            renderEpisodesList(anime);
                        });
                        switcher.appendChild(btn);
                    });
                } else {
                    switcher.classList.add('hidden');
                }
            }

            const isYokotaView = state.activeEpAuthor === '横田';
            let eps = isYokotaView
                ? [...(anime.episodes || [])]
                : [...(((otherWithEps.find(r => r.reviewer === state.activeEpAuthor) || {}).episodes) || [])].map((e, i) => ({
                    ...e,
                    id: `other_${state.activeEpAuthor}_${e.num ?? i}`,
                    num: e.num ?? parseEpNum(e.label),
                    author: state.activeEpAuthor
                }));

            eps.sort((a, b) => state.epOrderAsc
                ? (a.num ?? parseEpNum(a.label)) - (b.num ?? parseEpNum(b.label))
                : (b.num ?? parseEpNum(b.label)) - (a.num ?? parseEpNum(a.label)));

            if (state.epScoreFilter === 'best') eps = eps.filter(ep => isGodEpisode(ep, anime.scoreScale));
            else if (state.epScoreFilter === '7') eps = eps.filter(e => typeof e.score === 'number' && e.score >= 7);
            else if (state.epScoreFilter === '6') eps = eps.filter(e => typeof e.score === 'number' && e.score >= 6);
            else if (state.epScoreFilter === '5') eps = eps.filter(e => typeof e.score === 'number' && e.score <= 5);

            document.getElementById('epFilterCount').textContent = `${state.activeEpAuthor}：${eps.length}話表示`;
            const listEl = document.getElementById('episodesList');
            const emptyEl = document.getElementById('episodesEmpty');
            listEl.innerHTML = '';

            if (eps.length === 0) {
                emptyEl.classList.remove('hidden');
                return;
            }
            emptyEl.classList.add('hidden');

            eps.forEach(ep => {
                const authorLabel = ep.author || state.activeEpAuthor || '横田';
                const isGod = isGodEpisode(ep, anime.scoreScale);
                const card = document.createElement('article');
                card.id = `ep-card-${ep.id}`;
                card.className = `cine-card bg-white dark:bg-slate-900/70 border ${isGod ? 'border-amber-400/50' : (isYokotaView ? 'border-slate-200 dark:border-white/10' : 'border-indigo-500/30')} rounded-2xl p-5 space-y-3 transition-all`;

                const epNumVal = ep.num ?? parseEpNum(ep.label);
                const otherEpEntries = isYokotaView
                    ? (anime.otherReviews || [])
                        .map(r => {
                            const hit = (r.episodes || []).find(oe => (oe.num ?? parseEpNum(oe.label)) === epNumVal || oe.label === ep.label);
                            return hit ? { reviewer: r.reviewer, ...hit } : null;
                        })
                        .filter(Boolean)
                    : [];

                card.innerHTML = `
                    <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-white/10">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="text-base font-extrabold">${escapeHtml(ep.label)}</span>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isYokotaView ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30' : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30'}">${escapeHtml(authorLabel)}</span>
                            <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold ${getScoreBadgeClass(ep.score)}">${typeof ep.score === 'number' ? `${ep.score}点` : '未採点'}</span>
                            ${isGod ? '<span class="px-2.5 py-0.5 rounded-full text-xs font-black gold-badge">★ 神回</span>' : ''}
                            ${ep.scoreNote ? `<span class="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 font-semibold">${escapeHtml(ep.scoreNote)}</span>` : ''}
                        </div>
                        ${isYokotaView ? `
                        <div class="flex items-center gap-1">
                            <button type="button" class="toggle-best-btn p-2 rounded-lg transition-colors ${ep.isBest ? 'text-amber-400 bg-amber-500/15' : 'text-slate-400 hover:text-amber-400'}" title="★神回マーク切替">★</button>
                            <button type="button" class="edit-ep-btn p-2 rounded-lg text-slate-400 hover:text-brand-400" title="編集">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                            </button>
                            <button type="button" class="del-ep-btn p-2 rounded-lg text-slate-400 hover:text-rose-500" title="削除">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                            </button>
                        </div>
                        ` : '<span class="text-[10px] text-slate-400 font-semibold">他メンバー閲覧（点数計算対象外）</span>'}
                    </div>
                    ${ep.plot ? `<div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border-l-4 border-brand-500 text-xs text-slate-600 dark:text-slate-300"><strong class="text-brand-400 mr-1">要約:</strong>${escapeHtml(ep.plot)}</div>` : ''}
                    <div class="text-sm leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-200">${escapeHtml(ep.review)}</div>
                    ${otherEpEntries.length > 0 ? `
                        <div class="pt-2.5 border-t border-slate-100 dark:border-white/10">
                            <button type="button" class="toggle-other-ep-btn inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-500 dark:text-indigo-300 hover:underline">
                                <span>💬 他メンバーの感想を見る（${otherEpEntries.map(o => escapeHtml(o.reviewer)).join('・')}）</span>
                            </button>
                            <div class="other-ep-drawer hidden mt-2.5 space-y-2">
                                ${otherEpEntries.map(o => `
                                    <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/10 space-y-1">
                                        <div class="flex items-center justify-between gap-2">
                                            <span class="text-xs font-extrabold text-indigo-500 dark:text-indigo-300">${escapeHtml(o.reviewer)}</span>
                                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${getScoreBadgeClass(o.score)}">${typeof o.score === 'number' ? `${o.score}点` : '未採点'}</span>
                                        </div>
                                        <p class="text-xs leading-relaxed whitespace-pre-wrap text-slate-600 dark:text-slate-300">${escapeHtml(o.review)}</p>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}
                `;

                const toggleOtherBtn = card.querySelector('.toggle-other-ep-btn');
                if (toggleOtherBtn) {
                    toggleOtherBtn.addEventListener('click', () => {
                        const drawer = card.querySelector('.other-ep-drawer');
                        if (drawer) drawer.classList.toggle('hidden');
                    });
                }

                if (isYokotaView) {
                    card.querySelector('.toggle-best-btn').addEventListener('click', () => {
                        ep.isBest = !ep.isBest;
                        saveData();
                        renderDetailView();
                        showToast(ep.isBest ? `${ep.label}に★神回マークを付けました` : `${ep.label}の★神回マークを解除しました`);
                    });
                    card.querySelector('.edit-ep-btn').addEventListener('click', () => openEpisodeModal(ep));
                    card.querySelector('.del-ep-btn').addEventListener('click', () => {
                        openConfirm('各話感想の削除', `${ep.label} の感想を削除してもよろしいですか？`, () => {
                            anime.episodes = anime.episodes.filter(x => x.id !== ep.id);
                            saveData();
                            renderDetailView();
                            showToast(`${ep.label} を削除しました`);
                        });
                    });
                }

                listEl.appendChild(card);
            });
        }

        function renderSummaryTab(anime) {
            document.getElementById('summaryDisplay').textContent = anime.summary || 'まだ総評は記載されていません。「総評を編集」から自由に記述できます。';
            document.getElementById('summaryTextarea').value = anime.summary || '';
            document.getElementById('summaryDisplay').classList.remove('hidden');
            document.getElementById('summaryEditorWrap').classList.add('hidden');

            // 他メンバーの総評を著者名つきで並列表示
            const otherWrap = document.getElementById('otherSummariesContainer');
            if (otherWrap) {
                const otherSummaries = (anime.otherReviews || []).filter(r => r.summary && r.summary.trim());
                if (otherSummaries.length > 0) {
                    otherWrap.classList.remove('hidden');
                    otherWrap.innerHTML = otherSummaries.map(r => `
                        <div class="cine-card bg-white dark:bg-slate-900/65 border border-indigo-500/25 rounded-3xl p-5 sm:p-6 space-y-2.5">
                            <div class="flex items-center gap-2">
                                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30">著者：${escapeHtml(r.reviewer)}</span>
                                <span class="text-xs font-bold text-slate-400">総評・まとめ</span>
                            </div>
                            <div class="text-sm leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-200">${escapeHtml(r.summary)}</div>
                        </div>
                    `).join('');
                } else {
                    otherWrap.classList.add('hidden');
                    otherWrap.innerHTML = '';
                }
            }
        }

        function renderYokotaDetailTab(anime, yk) {
            const barsEl = document.getElementById('yokotaDetailBars');
            const gridEl = document.getElementById('yokotaDetailGrid');

            const rows = [
                { label: 'STORY', val: yk.story, max: 20, grad: 'from-indigo-500 to-purple-500' },
                { label: 'QUALITY', val: yk.quality, max: 15, grad: 'from-amber-400 to-orange-500' },
                { label: 'CHARACTER', val: yk.character, max: 15, grad: 'from-emerald-400 to-teal-500' }
            ];

            barsEl.innerHTML = rows.map(r => {
                const pct = yk.scored ? Math.max(0, Math.min(100, (r.val / r.max) * 100)) : 0;
                return `
                    <div class="space-y-1">
                        <div class="flex justify-between text-xs font-extrabold">
                            <span>${r.label}</span>
                            <span>${yk.scored ? r.val.toFixed(2) : '-'} / ${r.max}</span>
                        </div>
                        <div class="w-full h-2.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                            <div class="h-full rounded-full bg-gradient-to-r ${r.grad}" style="width:${pct.toFixed(1)}%"></div>
                        </div>
                    </div>
                `;
            }).join('');

            const y = anime.yokota || createDefaultYokota(5, false);
            gridEl.innerHTML = YOKOTA_SCHEMA.map(group => `
                <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-2">
                    <h4 class="text-xs font-black text-amber-500 dark:text-amber-400">${group.label}</h4>
                    <div class="space-y-1.5 text-xs">
                        ${group.items.map(it => `
                            <div class="flex justify-between">
                                <span class="text-slate-500 dark:text-slate-400">${it.label}</span>
                                <span class="font-bold">${y.scored ? (it.isAdjust && y[it.key] > 0 ? `+${y[it.key]}` : y[it.key]) : '-'}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `).join('');
        }

        /**
         * ============================================================
         * ボトムシート / モーダル操作
         * ============================================================
         */
        function openModal(id) {
            const el = document.getElementById(id);
            el.classList.remove('hidden');
            el.classList.add('flex');
            document.body.style.overflow = 'hidden';
        }

        function closeModal(id) {
            const el = document.getElementById(id);
            el.classList.add('hidden');
            el.classList.remove('flex');
            document.body.style.overflow = '';
            // 確認ダイアログが「実行する」以外で閉じられた場合はキャンセル扱いにする
            if (id === 'confirmModal' && state.pendingConfirmAction) {
                const onCancel = state.pendingConfirmCancel;
                state.pendingConfirmAction = null;
                state.pendingConfirmCancel = null;
                if (typeof onCancel === 'function') onCancel();
            }
        }

        function openConfirm(title, message, onOk, onCancel) {
            document.getElementById('confirmTitle').textContent = title;
            document.getElementById('confirmMessage').textContent = message;
            state.pendingConfirmAction = onOk;
            state.pendingConfirmCancel = typeof onCancel === 'function' ? onCancel : null;
            openModal('confirmModal');
        }

        function updateEpBestToggleUI() {
            const btn = document.getElementById('epBestToggleBtn');
            btn.className = state.selectedEpIsBest
                ? 'inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black gold-badge transition-all'
                : 'inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 transition-all';
        }

        function renderScorePicker() {
            const picker = document.getElementById('scorePicker');
            const wrap50 = document.getElementById('scoreInput50Wrap');
            const labelEl = document.getElementById('epScoreLabel');
            const anime = state.animes.find(x => x.id === state.currentAnimeId);
            const is50 = Boolean(anime && anime.scoreScale === 50);
            if (wrap50) {
                wrap50.classList.toggle('hidden', !is50);
                wrap50.classList.toggle('flex', is50);
            }
            if (labelEl) labelEl.textContent = is50 ? '評価点数（50点満点）' : '評価点数（7点基準・例外8点）';
            picker.classList.toggle('hidden', is50);
            if (is50) {
                const inp = document.getElementById('epScore50Input');
                if (inp) inp.value = typeof state.selectedPickerScore === 'number' ? state.selectedPickerScore : '';
                return;
            }
            picker.innerHTML = '';
            const scores = [1, 2, 3, 4, 5, 6, 7, 8, null];
            scores.forEach(sc => {
                const btn = document.createElement('button');
                btn.type = 'button';
                const active = state.selectedPickerScore === sc;
                btn.className = `py-2 rounded-xl text-xs font-extrabold border transition-all ${
                    active
                        ? 'gold-badge border-transparent scale-105'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-amber-400'
                }`;
                btn.textContent = sc === null ? '未' : `${sc}`;
                btn.addEventListener('click', () => {
                    state.selectedPickerScore = sc;
                    renderScorePicker();
                });
                picker.appendChild(btn);
            });
        }

        function openEpisodeModal(ep = null) {
            const anime = state.animes.find(a => a.id === state.currentAnimeId);
            if (!anime) return;

            if (ep) {
                document.getElementById('episodeModalTitle').textContent = `${ep.label} の感想を編集`;
                document.getElementById('editEpisodeId').value = ep.id;
                document.getElementById('epLabelInput').value = ep.label;
                document.getElementById('epScoreNoteInput').value = ep.scoreNote || '';
                document.getElementById('epPlotInput').value = ep.plot || '';
                document.getElementById('epReviewInput').value = ep.review || '';
                state.selectedPickerScore = typeof ep.score === 'number' ? ep.score : null;
                state.selectedEpIsBest = Boolean(ep.isBest);
            } else {
                const maxNum = (anime.episodes || []).reduce((max, e) => {
                    const n = e.num ?? parseEpNum(e.label);
                    return (n < 9999 && n > max) ? n : max;
                }, 0);
                document.getElementById('episodeModalTitle').textContent = `${anime.title} — 各話記録`;
                document.getElementById('editEpisodeId').value = '';
                document.getElementById('epLabelInput').value = anime.type === 'Movie' && maxNum === 0 ? '本編' : `${Math.floor(maxNum) + 1}話`;
                document.getElementById('epScoreNoteInput').value = '';
                document.getElementById('epPlotInput').value = '';
                document.getElementById('epReviewInput').value = '';
                state.selectedPickerScore = anime.scoreScale === 50 ? null : 5;
                state.selectedEpIsBest = false;
            }
            updateEpBestToggleUI();
            renderScorePicker();
            openModal('episodeModal');
        }

        // クイック記録（視聴中作品専用）
        function getNextQuickEpNum(anime) {
            const maxNum = (anime.episodes || []).reduce((max, e) => {
                const n = e.num ?? parseEpNum(e.label);
                return (typeof n === 'number' && !isNaN(n) && n < 9999 && n > max) ? n : max;
            }, 0);
            return Math.floor(maxNum) + 1;
        }

        function updateQuickBestToggleUI() {
            const btn = document.getElementById('quickBestToggleBtn');
            btn.className = state.quickRecordIsBest
                ? 'inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black gold-badge transition-all'
                : 'inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 transition-all';
        }

        function renderQuickScorePicker() {
            const picker = document.getElementById('quickScorePicker');
            picker.innerHTML = '';
            const scores = [1, 2, 3, 4, 5, 6, 7, null];
            scores.forEach(sc => {
                const btn = document.createElement('button');
                btn.type = 'button';
                const active = state.quickRecordScore === sc;
                btn.className = `py-2 rounded-xl text-xs font-extrabold border transition-all ${
                    active
                        ? 'gold-badge border-transparent scale-105'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-amber-400'
                }`;
                btn.textContent = sc === null ? '未' : `${sc}`;
                btn.addEventListener('click', () => {
                    state.quickRecordScore = sc;
                    renderQuickScorePicker();
                });
                picker.appendChild(btn);
            });
        }

        function openQuickRecordModal(animeId) {
            const anime = state.animes.find(a => a.id === animeId && a.status === 'watching');
            if (!anime) {
                showToast('視聴中の作品のみクイック記録できます');
                return;
            }
            const nextNum = getNextQuickEpNum(anime);
            const totalEpNum = parseInt(anime.totalEpisodes, 10) || 0;

            state.quickRecordAnimeId = anime.id;
            state.quickRecordScore = 5;
            state.quickRecordIsBest = false;

            document.getElementById('quickRecordAnimeId').value = anime.id;
            document.getElementById('quickRecordTitle').textContent = anime.title;
            document.getElementById('quickRecordSubtitle').textContent =
                `現在の進捗：${(anime.episodes || []).length} / ${totalEpNum > 0 ? `${totalEpNum}話` : '?話'}`;
            document.getElementById('quickEpNumInput').value = nextNum;
            document.getElementById('quickReviewInput').value = '';

            updateQuickBestToggleUI();
            renderQuickScorePicker();
            openModal('quickRecordModal');
            setTimeout(() => {
                const ta = document.getElementById('quickReviewInput');
                if (ta) ta.focus();
            }, 80);
        }

        function openFinalEpSuggestModal(anime, savedNum) {
            state.finalEpSuggestAnimeId = anime.id;
            document.getElementById('finalEpSuggestTitle').textContent = anime.title;
            document.getElementById('finalEpSuggestMessage').textContent =
                `全${anime.totalEpisodes}話のうち第${savedNum}話まで記録しました。ステータスを「視聴完了」に変更しますか？（このまま「視聴中」を続けることもできます）`;
            openModal('finalEpSuggestModal');
        }

        // 横田式17項目採点ボトムシート
        function openYokotaModal(animeId) {
            const anime = state.animes.find(a => a.id === animeId);
            if (!anime) return;
            state.editingYokotaAnimeId = animeId;
            document.getElementById('yokotaModalAnimeTitle').textContent = anime.title;

            const currentY = anime.yokota ? { ...createDefaultYokota(5, true), ...anime.yokota } : createDefaultYokota(5, true);
            const container = document.getElementById('yokotaSlidersContainer');
            container.innerHTML = '';

            YOKOTA_SCHEMA.forEach(group => {
                const sec = document.createElement('div');
                sec.className = 'space-y-3';
                sec.innerHTML = `
                    <div class="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-white/10">
                        <h4 class="text-xs sm:text-sm font-black text-amber-500 dark:text-amber-400">${group.label}</h4>
                        <span id="ykGroupSub_${group.group}" class="text-xs font-extrabold">-</span>
                    </div>
                `;
                group.items.forEach(item => {
                    const val = typeof currentY[item.key] === 'number' ? currentY[item.key] : (item.isAdjust ? 0 : 5);
                    const row = document.createElement('div');
                    row.className = 'space-y-1';
                    row.innerHTML = `
                        <div class="flex items-center justify-between text-xs">
                            <label for="yk_${item.key}" class="font-semibold text-slate-700 dark:text-slate-200">${item.label}</label>
                            <span id="ykVal_${item.key}" class="font-black text-amber-500 dark:text-amber-400 w-10 text-right">${item.isAdjust && val > 0 ? `+${val}` : val}</span>
                        </div>
                        <input type="range" id="yk_${item.key}" data-key="${item.key}" min="${item.min}" max="${item.max}" step="1" value="${val}" class="yokota-slider w-full h-2 rounded-lg bg-slate-200 dark:bg-slate-800 cursor-pointer">
                    `;
                    row.querySelector('input').addEventListener('input', updateYokotaLivePreview);
                    sec.appendChild(row);
                });
                container.appendChild(sec);
            });

            updateYokotaLivePreview();
            openModal('yokotaModal');
        }

        function readYokotaFormValues() {
            const obj = { scored: true };
            document.querySelectorAll('#yokotaSlidersContainer input[type="range"]').forEach(inp => {
                const v = parseFloat(inp.value);
                obj[inp.dataset.key] = isNaN(v) ? 0 : v;
                const valEl = document.getElementById(`ykVal_${inp.dataset.key}`);
                if (valEl) valEl.textContent = (inp.dataset.key === 'scriptAdjust' && v > 0) ? `+${v}` : `${v}`;
            });
            return obj;
        }

        function updateYokotaLivePreview() {
            const anime = state.animes.find(a => a.id === state.editingYokotaAnimeId);
            if (!anime) return;
            const yObj = readYokotaFormValues();
            const yCalc = calcYokotaScores(yObj, anime);
            const m = calcAnimeMetrics({ ...anime, yokota: yObj });

            document.getElementById('ykGroupSub_STORY').textContent = `${yCalc.story.toFixed(2)} / 20`;
            document.getElementById('ykGroupSub_QUALITY').textContent = `${yCalc.quality.toFixed(2)} / 15`;
            document.getElementById('ykGroupSub_CHARACTER').textContent = `${yCalc.character.toFixed(2)} / 15`;

            document.getElementById('ykLiveEp50').textContent = m.fifty !== null ? `${m.fifty.toFixed(1)} / 50` : '未採点';
            document.getElementById('ykLiveOverall50').textContent = `${yCalc.overall.toFixed(1)} / 50`;
            document.getElementById('ykLiveTotal100').textContent = m.total100 !== null ? `${m.total100.toFixed(1)} / 100` : `${(yCalc.overall * 2).toFixed(1)} / 100`;
        }

        function openAnimeEditModal(anime) {
            document.getElementById('editAnimeId').value = anime.id;
            document.getElementById('editAnimeTitle').value = anime.title;
            document.getElementById('editAnimeType').value = anime.type;
            document.getElementById('editAnimeTotalEp').value = anime.totalEpisodes || '';
            document.getElementById('editAnimeYear').value = anime.broadcastYear || '';
            document.getElementById('editAnimeCour').value = anime.broadcastCour || '';
            document.getElementById('editAnimeWatchedAt').value = anime.watchedAt || '';
            document.getElementById('editAnimeStudio').value = anime.studio || '';
            document.getElementById('editAnimeTags').value = (anime.tags || []).join(', ');
            document.getElementById('editAnimeImageUrl').value = anime.imageUrl || '';
            document.getElementById('editAnimeOfficialUrl').value = anime.officialUrl || '';
            document.getElementById('editAnimeManualTotal').value = typeof anime.manualTotal === 'number' ? anime.manualTotal : '';
            document.getElementById('editAnimeScoreScale').value = anime.scoreScale === 5 ? '5' : anime.scoreScale === 50 ? '50' : '7';
            openModal('animeModal');
        }

        // 他メンバーの感想ボトムシート（横田視聴済み作品のサブ閲覧専用）
        function openOtherReviewsModal(animeId) {
            const anime = state.animes.find(a => a.id === animeId);
            if (!anime || !anime.otherReviews || anime.otherReviews.length === 0) return;
            state.activeOtherReviewerIdx = 0;
            document.getElementById('otherReviewsModalTitle').textContent = anime.title;
            renderOtherReviewsModalContent(anime);
            openModal('otherReviewsModal');
        }

        function renderOtherReviewsModalContent(anime) {
            const list = anime.otherReviews || [];
            const tabsEl = document.getElementById('otherReviewerTabs');
            const bodyEl = document.getElementById('otherReviewsBody');
            tabsEl.innerHTML = '';

            list.forEach((entry, idx) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                const active = idx === state.activeOtherReviewerIdx;
                btn.className = `shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    active ? 'gold-badge' : 'bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                }`;
                btn.textContent = `${entry.reviewer}（${(entry.episodes || []).length}話${entry.summary ? '＋総評' : ''}）`;
                btn.addEventListener('click', () => {
                    state.activeOtherReviewerIdx = idx;
                    renderOtherReviewsModalContent(anime);
                });
                tabsEl.appendChild(btn);
            });

            const current = list[state.activeOtherReviewerIdx] || list[0];
            if (!current) {
                bodyEl.innerHTML = '<p class="text-xs text-slate-400">感想データがありません。</p>';
                return;
            }

            const summaryHtml = current.summary ? `
                <div class="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 space-y-1.5">
                    <p class="text-[11px] font-black text-indigo-500 dark:text-indigo-300">${escapeHtml(current.reviewer)} の総評・まとめ</p>
                    <p class="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-200">${escapeHtml(current.summary)}</p>
                </div>
            ` : '';

            const epsHtml = (current.episodes || []).length > 0 ? `
                <div class="space-y-2.5">
                    <p class="text-xs font-bold text-slate-500 dark:text-slate-400">各話感想（${current.episodes.length}話）</p>
                    ${current.episodes.map(ep => `
                        <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-1.5">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-xs sm:text-sm font-extrabold">${escapeHtml(ep.label)}</span>
                                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${getScoreBadgeClass(ep.score)}">${typeof ep.score === 'number' ? `${ep.score}点` : '未採点'}</span>
                            </div>
                            <p class="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap text-slate-600 dark:text-slate-300">${escapeHtml(ep.review)}</p>
                        </div>
                    `).join('')}
                </div>
            ` : '<p class="text-xs text-slate-400">各話感想の記録はありません。</p>';

            bodyEl.innerHTML = summaryHtml + epsHtml;
        }

        /**
         * ============================================================
         * 設定・バックアップ（JSON書き出し／復元・Neon Postgres連携）
         * ============================================================
         */
        function formatDateTimeJa(isoStr) {
            if (!isoStr) return '';
            const d = new Date(isoStr);
            if (isNaN(d.getTime())) return '';
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            const hh = String(d.getHours()).padStart(2, '0');
            const mi = String(d.getMinutes()).padStart(2, '0');
            return `${yyyy}/${mm}/${dd} ${hh}:${mi}`;
        }

        function formatDateTimeSecJa(isoStr) {
            if (!isoStr) return '';
            const d = new Date(isoStr);
            if (isNaN(d.getTime())) return '';
            const ss = String(d.getSeconds()).padStart(2, '0');
            return `${formatDateTimeJa(isoStr)}:${ss}`;
        }

        function renderAutoBackupList() {
            const listEl = document.getElementById('autoBackupList');
            const badgeEl = document.getElementById('autoBackupCountBadge');
            if (!listEl) return;

            const backups = loadAutoBackups();
            if (badgeEl) {
                badgeEl.textContent = `${backups.length} / ${MAX_AUTO_BACKUPS}件`;
            }

            listEl.innerHTML = '';
            if (backups.length === 0) {
                listEl.innerHTML = '<p class="text-[11px] text-slate-400 text-center py-4">まだ自動バックアップ履歴はありません（データを編集・保存すると直前の状態が自動で残ります）</p>';
                return;
            }

            backups.forEach((bk, idx) => {
                const works = typeof bk.workCount === 'number' ? bk.workCount : (Array.isArray(bk.data) ? bk.data.length : 0);
                const eps = typeof bk.epCount === 'number' ? bk.epCount : countTotalEpisodesInList(bk.data);
                const timeLabel = formatDateTimeSecJa(bk.savedAt) || '日時不明';

                const row = document.createElement('div');
                row.className = 'flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10';
                row.innerHTML = `
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                            <span class="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0">${idx + 1}回前</span>
                            <span class="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">${escapeHtml(timeLabel)}</span>
                        </div>
                        <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${works}作品・${eps}話</p>
                    </div>
                    <button type="button" class="restore-auto-bk-btn shrink-0 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors">
                        この状態に戻す
                    </button>
                `;

                row.querySelector('.restore-auto-bk-btn').addEventListener('click', () => {
                    if (!Array.isArray(bk.data)) {
                        showToast('この履歴データは読み込めませんでした');
                        return;
                    }
                    openConfirm(
                        '自動バックアップから復元',
                        `${timeLabel} の状態（${works}作品・${eps}話）に戻しますか？\n※戻す直前の現在の状態も自動で履歴に残ります。`,
                        () => {
                            state.animes = bk.data.map(hydrateAnime);
                            saveData();
                            updateNavBadges();
                            updateBackupSettingsUI();
                            closeModal('settingsModal');
                            renderCurrentView();
                            showToast(`${works}作品・${eps}話の状態に復元しました`);
                        }
                    );
                });

                listEl.appendChild(row);
            });
        }

        function getSavedNeonConnStr() {
            try {
                return (localStorage.getItem(STORAGE_KEY_NEON_CONN) || '').trim();
            } catch (_) {
                return '';
            }
        }

        function setNeonStatusMessage(msg, type = 'info') {
            const el = document.getElementById('neonStatusMessage');
            if (!el) return;
            if (!msg) {
                el.classList.add('hidden');
                el.textContent = '';
                return;
            }
            el.classList.remove('hidden', 'text-emerald-500', 'text-rose-500', 'text-amber-500', 'text-slate-400');
            if (type === 'success') el.classList.add('text-emerald-500');
            else if (type === 'error') el.classList.add('text-rose-500');
            else if (type === 'warn') el.classList.add('text-amber-500');
            else el.classList.add('text-slate-400');
            el.textContent = msg;
        }

        function updateBackupSettingsUI() {
            const lastExport = localStorage.getItem(STORAGE_KEY_LAST_EXPORT) || '';
            const exportBadge = document.getElementById('lastExportDateBadge');
            if (exportBadge) {
                exportBadge.textContent = lastExport
                    ? `最終書き出し：${formatDateTimeJa(lastExport)}`
                    : '最終書き出し：未実行';
            }

            const connStr = getSavedNeonConnStr();
            const hasConn = Boolean(connStr);
            const connInput = document.getElementById('neonConnInput');
            if (connInput && document.activeElement !== connInput) {
                connInput.value = connStr;
            }

            const statusBadge = document.getElementById('neonConnStatusBadge');
            if (statusBadge) {
                statusBadge.textContent = hasConn ? '接続情報 保存済み' : '未設定（ブラウザ保存のみ）';
                statusBadge.className = hasConn
                    ? 'text-[11px] font-bold px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                    : 'text-[11px] font-bold px-2.5 py-1 rounded-xl bg-slate-200/80 dark:bg-white/10 text-slate-500 dark:text-slate-400';
            }

            const saveBtn = document.getElementById('neonSaveBtn');
            const loadBtn = document.getElementById('neonLoadBtn');
            if (saveBtn) saveBtn.disabled = !hasConn;
            if (loadBtn) loadBtn.disabled = !hasConn;

            const lastSync = localStorage.getItem(STORAGE_KEY_NEON_LAST_SYNC) || '';
            const syncEl = document.getElementById('neonLastSyncText');
            if (syncEl) {
                syncEl.textContent = lastSync
                    ? `Neon最終保存：${formatDateTimeJa(lastSync)}`
                    : 'Neon最終保存：未実行';
            }

            refreshGithubSettingsUI();
            renderAutoBackupList();
        }

        function openSettingsModal() {
            setNeonStatusMessage('');
            updateBackupSettingsUI();
            openModal('settingsModal');
        }

        // JSON書き出し（接続情報は一切含めず state.animes のみ出力）
        function exportBackupJson() {
            const blob = new Blob([JSON.stringify(state.animes, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `aninote_backup_${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);

            try {
                localStorage.setItem(STORAGE_KEY_LAST_EXPORT, new Date().toISOString());
            } catch (_) {}
            updateBackupSettingsUI();
            showToast('JSONバックアップを書き出しました');
        }

        // JSON読み込み（復元）
        function importBackupJsonFile(file) {
            if (!file) return;
            const reader = new FileReader();
            reader.onload = ev => {
                try {
                    const parsed = JSON.parse(ev.target.result);
                    if (!Array.isArray(parsed)) throw new Error();
                    state.animes = parsed.map(hydrateAnime);
                    saveData();
                    updateNavBadges();
                    closeModal('settingsModal');
                    showToast(`${state.animes.length}作品を復元しました`);
                    switchMainTab('archive');
                } catch (_) {
                    showToast('JSONファイルの形式が正しくありません');
                }
            };
            reader.readAsText(file, 'UTF-8');
        }

        // Neon SQL over HTTP エンドポイント生成
        function getNeonHttpEndpoint(connStr) {
            const trimmed = String(connStr || '').trim();
            if (!/^postgres(ql)?:\/\//i.test(trimmed)) {
                throw new Error('接続文字列は postgresql:// または postgres:// で始まる形式で入力してください');
            }
            const parsed = new URL(trimmed.replace(/^postgres(ql)?:\/\//i, 'https://'));
            if (!parsed.hostname) {
                throw new Error('接続文字列からNeonのホスト名を取得できませんでした');
            }
            return `https://${parsed.hostname}/sql`;
        }

        // Neon HTTP SQL 実行（ブラウザ直接通信）
        async function execNeonSql(connStr, query, params = []) {
            const endpoint = getNeonHttpEndpoint(connStr);
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Neon-Connection-String': connStr
                },
                body: JSON.stringify({ query, params })
            });
            const text = await res.text();
            let json = null;
            try { json = JSON.parse(text); } catch (_) {}

            if (!res.ok) {
                const detail = (json && (json.message || json.error)) || `HTTP ${res.status}`;
                throw new Error(`Neonエラー: ${detail}`);
            }
            return json || {};
        }

        // 今のデータをNeonに保存
        async function saveBackupToNeon() {
            const connStr = getSavedNeonConnStr();
            if (!connStr) {
                setNeonStatusMessage('先にNeonの接続文字列を保存してください。ブラウザの保存は維持されています。', 'warn');
                return;
            }
            const saveBtn = document.getElementById('neonSaveBtn');
            const loadBtn = document.getElementById('neonLoadBtn');
            saveBtn.disabled = true;
            loadBtn.disabled = true;
            const prevLabel = saveBtn.textContent;
            saveBtn.textContent = 'Neonへ保存中...';
            setNeonStatusMessage('Neonに接続してデータを保存しています...', 'info');

            try {
                // バックアップ用テーブルを作成（初回のみ）
                await execNeonSql(
                    connStr,
                    `CREATE TABLE IF NOT EXISTS aninote_backups (
                        id TEXT PRIMARY KEY,
                        payload JSONB NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )`
                );
                // 作品データのみを保存（接続情報は含めない）
                const payloadJson = JSON.stringify(state.animes);
                await execNeonSql(
                    connStr,
                    `INSERT INTO aninote_backups (id, payload, updated_at)
                     VALUES ($1, $2::jsonb, NOW())
                     ON CONFLICT (id)
                     DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
                    ['default', payloadJson]
                );
                const nowIso = new Date().toISOString();
                try { localStorage.setItem(STORAGE_KEY_NEON_LAST_SYNC, nowIso); } catch (_) {}
                updateBackupSettingsUI();
                setNeonStatusMessage(`Neonに ${state.animes.length}作品 のデータを保存しました。`, 'success');
                showToast(`Neonに ${state.animes.length}作品を保存しました`);
            } catch (err) {
                setNeonStatusMessage(`Neonへの保存に失敗しました（${err.message || '通信エラー'}）。ブラウザの保存はそのまま有効です。`, 'error');
                showToast('Neonへの保存に失敗しました（ブラウザ保存は継続中）');
            } finally {
                saveBtn.textContent = prevLabel;
                updateBackupSettingsUI();
            }
        }

        // Neonからデータを読み込んで復元
        async function loadBackupFromNeon() {
            const connStr = getSavedNeonConnStr();
            if (!connStr) {
                setNeonStatusMessage('先にNeonの接続文字列を保存してください。', 'warn');
                return;
            }
            const saveBtn = document.getElementById('neonSaveBtn');
            const loadBtn = document.getElementById('neonLoadBtn');
            saveBtn.disabled = true;
            loadBtn.disabled = true;
            const prevLabel = loadBtn.textContent;
            loadBtn.textContent = 'Neonから読み込み中...';
            setNeonStatusMessage('Neonからバックアップデータを読み込んでいます...', 'info');

            try {
                const res = await execNeonSql(
                    connStr,
                    'SELECT payload, updated_at FROM aninote_backups WHERE id = $1',
                    ['default']
                );
                const rows = Array.isArray(res.rows) ? res.rows : [];
                if (rows.length === 0) {
                    setNeonStatusMessage('Neonに保存されたバックアップデータが見つかりませんでした。先に「Neonに今のデータを保存」を実行してください。', 'warn');
                    showToast('Neonに保存データがありません');
                    return;
                }
                const rawPayload = rows[0].payload;
                const parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
                if (!Array.isArray(parsed)) {
                    throw new Error('保存データの形式が正しくありません');
                }
                const updatedAtText = rows[0].updated_at ? `（保存日時：${formatDateTimeJa(rows[0].updated_at)}）` : '';
                openConfirm(
                    'Neonからデータを復元',
                    `Neonに保存されている ${parsed.length}作品${updatedAtText} のデータで現在のブラウザデータを置き換えますか？`,
                    () => {
                        state.animes = parsed.map(hydrateAnime);
                        saveData();
                        updateNavBadges();
                        closeModal('settingsModal');
                        setNeonStatusMessage(`Neonから ${state.animes.length}作品を復元しました。`, 'success');
                        showToast(`Neonから ${state.animes.length}作品を復元しました`);
                        switchMainTab('archive');
                    }
                );
            } catch (err) {
                setNeonStatusMessage(`Neonからの読み込みに失敗しました（${err.message || '通信エラー'}）。ブラウザの保存データは変更されていません。`, 'error');
                showToast('Neonからの読み込みに失敗しました（ブラウザ保存は維持）');
            } finally {
                loadBtn.textContent = prevLabel;
                updateBackupSettingsUI();
            }
        }


        /**
         * ============================================================
         * GitHub同期（データベース方式）
         * リポジトリの data.json を全端末共通の保存先にする。
         * 読み書きは Git Data API 経由（Contents API の 1MB 制限を回避）。
         * トークン未設定・通信失敗時はブラウザ保存のみで動作する。
         * ============================================================
         */
        const GH_SYNC_CONFIG = { owner: 'yokochannn', repo: 'aninote', path: 'data.json', branch: 'main' };
        let ghSyncTimer = null;
        let ghSyncInFlight = false;
        let ghSyncPending = false;
        let ghSyncFailCount = 0;
        let ghApplyingRemote = false;

        function getSavedGithubToken() {
            try {
                return (localStorage.getItem(STORAGE_KEY_GITHUB_TOKEN) || '').trim();
            } catch (_) {
                return '';
            }
        }

        function setGithubStatusMessage(msg, type = 'info') {
            const el = document.getElementById('githubStatusMessage');
            if (!el) return;
            el.textContent = msg || '';
            el.classList.toggle('hidden', !msg);
            el.classList.remove('text-emerald-500', 'text-rose-500', 'text-amber-500');
            if (type === 'success') el.classList.add('text-emerald-500');
            else if (type === 'error') el.classList.add('text-rose-500');
            else if (type === 'warn') el.classList.add('text-amber-500');
        }

        function refreshGithubSettingsUI() {
            const token = getSavedGithubToken();
            const hasToken = Boolean(token);
            const tokenInput = document.getElementById('githubTokenInput');
            if (tokenInput && document.activeElement !== tokenInput) {
                tokenInput.value = token;
            }
            const badge = document.getElementById('githubConnStatusBadge');
            if (badge) {
                badge.textContent = hasToken ? 'トークン保存済み' : '未設定（ブラウザ保存のみ）';
                badge.className = hasToken
                    ? 'text-[11px] font-bold px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                    : 'text-[11px] font-bold px-2.5 py-1 rounded-xl bg-slate-200/80 dark:bg-white/10 text-slate-500 dark:text-slate-400';
            }
            const saveBtn = document.getElementById('githubSaveBtn');
            const loadBtn = document.getElementById('githubLoadBtn');
            if (saveBtn) saveBtn.disabled = !hasToken;
            if (loadBtn) loadBtn.disabled = !hasToken;
            const lastSync = localStorage.getItem(STORAGE_KEY_GITHUB_LAST_SYNC) || '';
            const syncEl = document.getElementById('githubLastSyncText');
            if (syncEl) {
                syncEl.textContent = lastSync
                    ? `GitHub最終同期：${formatDateTimeJa(lastSync)}`
                    : 'GitHub最終同期：未実行';
            }
        }

        function ghSimpleHash(str) {
            let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
            for (let i = 0; i < str.length; i++) {
                const ch = str.charCodeAt(i);
                h1 = Math.imul(h1 ^ ch, 2654435761);
                h2 = Math.imul(h2 ^ ch, 1597334677);
            }
            h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
            h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
            return (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16) + ':' + str.length;
        }

        function ghB64Encode(str) {
            const bytes = new TextEncoder().encode(str);
            let bin = '';
            const CHUNK = 0x8000;
            for (let i = 0; i < bytes.length; i += CHUNK) {
                bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
            }
            return btoa(bin);
        }

        async function ghApi(apiPath, opts = {}) {
            const token = getSavedGithubToken();
            const headers = {
                'Accept': 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28'
            };
            if (token) headers['Authorization'] = 'Bearer ' + token;
            if (opts.raw) headers['Accept'] = 'application/vnd.github.raw+json';
            const res = await fetch(`https://api.github.com${apiPath}`, {
                method: opts.method || 'GET',
                headers,
                body: opts.body ? JSON.stringify(opts.body) : undefined
            });
            if (!res.ok) {
                let detail = '';
                try {
                    const j = await res.json();
                    detail = j && j.message ? j.message : '';
                } catch (_) {}
                const err = new Error(`GitHub API ${res.status}${detail ? ': ' + detail : ''}`);
                err.status = res.status;
                throw err;
            }
            return opts.raw ? res.text() : res.json();
        }

        function ghRepoBase() {
            return `/repos/${GH_SYNC_CONFIG.owner}/${GH_SYNC_CONFIG.repo}`;
        }

        // GitHub上の data.json を取得（なければ null）
        async function fetchGithubRemoteRaw() {
            try {
                const text = await ghApi(`${ghRepoBase()}/contents/${GH_SYNC_CONFIG.path}?ref=${GH_SYNC_CONFIG.branch}`, { raw: true });
                return text;
            } catch (err) {
                if (err.status === 404) return null;
                throw err;
            }
        }

        // GitHubへ現在のデータをコミット（Git Data API 経由）
        // 競合（別の端末・タブや外部コミットでheadが進んだ）場合は、最新のheadを
        // 読み直して数回リトライする。保存中に追加の編集があった場合も取りこぼさない。
        async function pushToGithub(manual = false) {
            const token = getSavedGithubToken();
            if (!token) {
                if (manual) setGithubStatusMessage('先にGitHubトークンを保存してください。', 'warn');
                return false;
            }
            if (ghSyncInFlight) { ghSyncPending = true; return false; }
            const raw = JSON.stringify(state.animes, null, 2);
            const hash = ghSimpleHash(JSON.stringify(state.animes));
            if (!manual && localStorage.getItem(STORAGE_KEY_GITHUB_LAST_HASH) === hash) return true;

            ghSyncInFlight = true;
            let succeeded = false;
            try {
                const base = ghRepoBase();
                const blob = await ghApi(`${base}/git/blobs`, {
                    method: 'POST',
                    body: { content: ghB64Encode(raw), encoding: 'base64' }
                });
                let lastErr = null;
                for (let attempt = 0; attempt < 4; attempt++) {
                    if (attempt > 0) await new Promise(r => setTimeout(r, 700 * attempt));
                    const ref = await ghApi(`${base}/git/ref/heads/${GH_SYNC_CONFIG.branch}`);
                    const headSha = ref.object.sha;
                    const headCommit = await ghApi(`${base}/git/commits/${headSha}`);
                    const tree = await ghApi(`${base}/git/trees`, {
                        method: 'POST',
                        body: {
                            base_tree: headCommit.tree.sha,
                            tree: [{ path: GH_SYNC_CONFIG.path, mode: '100644', type: 'blob', sha: blob.sha }]
                        }
                    });
                    const commit = await ghApi(`${base}/git/commits`, {
                        method: 'POST',
                        body: {
                            message: `AniNote data sync (${state.animes.length} works)`,
                            tree: tree.sha,
                            parents: [headSha]
                        }
                    });
                    try {
                        await ghApi(`${base}/git/refs/heads/${GH_SYNC_CONFIG.branch}`, {
                            method: 'PATCH',
                            body: { sha: commit.sha }
                        });
                        lastErr = null;
                        break;
                    } catch (err) {
                        if (err.status === 422) { lastErr = err; continue; }
                        throw err;
                    }
                }
                if (lastErr) {
                    setGithubStatusMessage('GitHub側のデータが新しいため、自動保存を保留しました。「GitHubから読み込んで戻す」で取り込んでから編集してください。', 'warn');
                    showToast('GitHub側が新しいため同期を保留しました');
                    return false;
                }
                try {
                    localStorage.setItem(STORAGE_KEY_GITHUB_LAST_HASH, hash);
                    localStorage.setItem(STORAGE_KEY_GITHUB_LAST_SYNC, new Date().toISOString());
                } catch (_) {}
                succeeded = true;
                ghSyncFailCount = 0;
                if (manual) {
                    setGithubStatusMessage(`GitHubに ${state.animes.length}作品 のデータを保存しました。`, 'success');
                    showToast(`GitHubに ${state.animes.length}作品を保存しました`);
                }
                refreshGithubSettingsUI();
                return true;
            } catch (err) {
                if (manual) {
                    setGithubStatusMessage(`GitHubへの保存に失敗しました（${err.message || '通信エラー'}）。ブラウザの保存はそのまま有効です。`, 'error');
                    showToast('GitHubへの保存に失敗しました（ブラウザ保存は継続中）');
                }
                return false;
            } finally {
                ghSyncInFlight = false;
                const currentHash = ghSimpleHash(JSON.stringify(state.animes));
                const hasUnsaved = localStorage.getItem(STORAGE_KEY_GITHUB_LAST_HASH) !== currentHash;
                if (getSavedGithubToken() && hasUnsaved && !ghApplyingRemote) {
                    if (succeeded || ghSyncPending) {
                        // 保存中の追加編集・競合リクエストは間を置いて自動で再送する
                        ghSyncPending = false;
                        if (ghSyncTimer) clearTimeout(ghSyncTimer);
                        ghSyncTimer = setTimeout(() => { pushToGithub(false); }, 1200);
                    } else if (ghSyncFailCount < 5) {
                        // 失敗時は少し待って自動リトライ（上限あり）
                        ghSyncFailCount++;
                        if (ghSyncTimer) clearTimeout(ghSyncTimer);
                        ghSyncTimer = setTimeout(() => { pushToGithub(false); }, 15000);
                    }
                }
            }
        }

        function scheduleGithubSync() {
            if (ghApplyingRemote) return;
            if (!getSavedGithubToken()) return;
            if (ghSyncTimer) clearTimeout(ghSyncTimer);
            ghSyncTimer = setTimeout(() => { pushToGithub(false); }, 2500);
        }

        // リモートデータを現在の状態へ適用（適用前のローカル状態は自動バックアップへ退避）
        function applyGithubData(parsed) {
            try {
                const prevRaw = localStorage.getItem(STORAGE_KEY_DATA);
                if (prevRaw) pushAutoBackupSnapshot(prevRaw);
            } catch (_) {}
            ghApplyingRemote = true;
            const seenIds = new Set();
            state.animes = [];
            parsed.forEach(item => {
                const h = hydrateAnime(item);
                if (!seenIds.has(h.id)) {
                    seenIds.add(h.id);
                    state.animes.push(h);
                }
            });
            saveData();
            try {
                localStorage.setItem(STORAGE_KEY_GITHUB_LAST_HASH, ghSimpleHash(JSON.stringify(state.animes)));
                localStorage.setItem(STORAGE_KEY_GITHUB_LAST_SYNC, new Date().toISOString());
            } catch (_) {}
            ghApplyingRemote = false;
            updateNavBadges();
            renderCurrentView();
        }

        // GitHubから最新データを取り込む
        async function pullFromGithub(opts = {}) {
            const manual = Boolean(opts.manual);
            if (!getSavedGithubToken()) {
                if (manual) setGithubStatusMessage('先にGitHubトークンを保存してください。', 'warn');
                return false;
            }
            try {
                const remoteText = await fetchGithubRemoteRaw();
                if (remoteText === null) {
                    if (manual) {
                        setGithubStatusMessage('GitHubに data.json がまだありません。先に「GitHubに今のデータを保存」を実行してください。', 'warn');
                        showToast('GitHubに保存データがありません');
                    }
                    return false;
                }
                const parsed = JSON.parse(remoteText);
                if (!Array.isArray(parsed)) throw new Error('保存データの形式が正しくありません');
                const remoteHash = ghSimpleHash(JSON.stringify(parsed));
                const localHash = ghSimpleHash(JSON.stringify(state.animes));
                if (remoteHash === localHash) {
                    try { localStorage.setItem(STORAGE_KEY_GITHUB_LAST_HASH, localHash); } catch (_) {}
                    if (manual) setGithubStatusMessage('GitHubのデータと現在のデータは同じです。', 'info');
                    return true;
                }
                if (manual) {
                    setGithubStatusMessage(`GitHubに新しいデータ（${parsed.length}作品）が見つかりました。確認ダイアログで「実行する」を押すと取り込みます。`, 'info');
                    openConfirm(
                        'GitHubからデータを復元',
                        `GitHubに保存されている ${parsed.length}作品 のデータで現在のブラウザデータを置き換えますか？\n※置き換え前の現在の状態は自動バックアップに残ります。`,
                        () => {
                            applyGithubData(parsed);
                            closeModal('settingsModal');
                            setGithubStatusMessage(`GitHubから ${state.animes.length}作品を復元しました。`, 'success');
                            showToast(`GitHubから ${state.animes.length}作品を復元しました`);
                            switchMainTab('archive');
                        },
                        () => {
                            setGithubStatusMessage('取り込みをキャンセルしました。現在のデータは変更されていません。', 'warn');
                        }
                    );
                    return true;
                }
                // 起動時の自動取り込み：この端末に未同期の編集がある場合は上書きしない
                const lastHash = localStorage.getItem(STORAGE_KEY_GITHUB_LAST_HASH) || '';
                if (lastHash && localHash !== lastHash && remoteHash !== lastHash) {
                    showToast('GitHubとこの端末で内容が異なります。設定のGitHub同期から取り込みを確認してください');
                    setGithubStatusMessage('GitHub側とこの端末側の両方が変更されています。取り込む場合は「GitHubから読み込んで戻す」を押してください（現在の端末の状態は自動バックアップに残ります）。', 'warn');
                    return false;
                }
                applyGithubData(parsed);
                showToast('GitHubから最新データを読み込みました');
                return true;
            } catch (err) {
                if (manual) {
                    setGithubStatusMessage(`GitHubからの読み込みに失敗しました（${err.message || '通信エラー'}）。ブラウザの保存データは変更されていません。`, 'error');
                    showToast('GitHubからの読み込みに失敗しました（ブラウザ保存は維持）');
                }
                return false;
            }
        }

        async function saveBackupToGithub() {
            const btn = document.getElementById('githubSaveBtn');
            const loadBtn = document.getElementById('githubLoadBtn');
            if (btn) btn.disabled = true;
            if (loadBtn) loadBtn.disabled = true;
            setGithubStatusMessage('GitHubにデータを保存しています...', 'info');
            await pushToGithub(true);
            refreshGithubSettingsUI();
            if (btn) btn.disabled = !getSavedGithubToken();
            if (loadBtn) loadBtn.disabled = !getSavedGithubToken();
        }

        async function loadBackupFromGithub() {
            const btn = document.getElementById('githubSaveBtn');
            const loadBtn = document.getElementById('githubLoadBtn');
            if (btn) btn.disabled = true;
            if (loadBtn) loadBtn.disabled = true;
            setGithubStatusMessage('GitHubからデータを読み込んでいます...', 'info');
            try {
                await pullFromGithub({ manual: true });
            } finally {
                // 「読み込んでいます...」のまま固まらないよう、終了状態の表示を保証する
                const msgEl = document.getElementById('githubStatusMessage');
                const confirmOpen = !document.getElementById('confirmModal').classList.contains('hidden');
                if (msgEl && msgEl.textContent.startsWith('GitHubからデータを読み込んでいます') && !confirmOpen) {
                    setGithubStatusMessage('GitHubからの読み込みが完了しました。', 'success');
                }
                refreshGithubSettingsUI();
                if (btn) btn.disabled = !getSavedGithubToken();
                if (loadBtn) loadBtn.disabled = !getSavedGithubToken();
            }
        }

        /**
         * ============================================================
         * イベントリスナー登録
         * ============================================================
         */
        function initEvents() {
            // テーマ切替
            document.getElementById('themeToggleBtn').addEventListener('click', () => {
                const isDark = document.documentElement.classList.toggle('dark');
                localStorage.setItem(STORAGE_KEY_THEME, isDark ? 'dark' : 'light');
            });

            // ヘッダー設定（バックアップ）ボタン
            document.getElementById('openSettingsBtn').addEventListener('click', openSettingsModal);

            // ヘッダーロゴ・ボトムナビ
            document.getElementById('brandHomeBtn').addEventListener('click', () => switchMainTab('watching'));
            document.querySelectorAll('.bottom-nav-btn').forEach(btn => {
                btn.addEventListener('click', () => switchMainTab(btn.dataset.mainTab));
            });

            // 視聴中／サジェストからの追加ボタン
            document.getElementById('watchingGoAddBtn').addEventListener('click', () => {
                const r = document.querySelector('input[name="addStatus"][value="watching"]');
                if (r) r.checked = true;
                switchMainTab('add');
            });
            document.getElementById('planGoAddBtn').addEventListener('click', () => {
                const r = document.querySelector('input[name="addStatus"][value="plan"]');
                if (r) r.checked = true;
                switchMainTab('add');
            });

            // アーカイブ絞り込み・ソート
            document.querySelectorAll('.archive-mode-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    state.archiveViewMode = btn.dataset.archiveMode;
                    renderArchiveView();
                });
            });
            document.querySelectorAll('.archive-status-pill').forEach(btn => {
                btn.addEventListener('click', () => {
                    state.archiveStatusFilter = btn.dataset.status;
                    renderArchiveView();
                });
            });
            document.getElementById('bulkFetchMediaBtn').addEventListener('click', bulkFetchMissingMedia);
            document.getElementById('addTabBulkFetchBtn').addEventListener('click', bulkFetchMissingMedia);

            const searchInput = document.getElementById('searchInput');
            const clearSearchBtn = document.getElementById('clearSearchBtn');
            searchInput.addEventListener('input', e => {
                state.search = e.target.value;
                clearSearchBtn.classList.toggle('hidden', !state.search);
                renderArchiveView();
            });
            clearSearchBtn.addEventListener('click', () => {
                state.search = '';
                searchInput.value = '';
                clearSearchBtn.classList.add('hidden');
                renderArchiveView();
            });

            document.getElementById('typeFilter').addEventListener('change', e => {
                state.typeFilter = e.target.value;
                renderArchiveView();
            });
            document.getElementById('studioFilter').addEventListener('change', e => {
                state.studioFilter = e.target.value;
                renderArchiveView();
            });
            document.getElementById('watchedFilter').addEventListener('change', e => {
                state.watchedFilter = e.target.value;
                renderArchiveView();
            });
            document.getElementById('groupBySelect').addEventListener('change', e => {
                state.groupBy = e.target.value;
                renderArchiveView();
            });
            document.getElementById('sortSelect').addEventListener('change', e => {
                state.sort = e.target.value;
                renderArchiveView();
            });
            document.getElementById('resetArchiveFiltersBtn').addEventListener('click', () => {
                state.search = '';
                state.typeFilter = 'all';
                state.studioFilter = 'all';
                state.watchedFilter = 'all';
                state.selectedTag = 'all';
                searchInput.value = '';
                clearSearchBtn.classList.add('hidden');
                document.getElementById('typeFilter').value = 'all';
                document.getElementById('studioFilter').value = 'all';
                document.getElementById('watchedFilter').value = 'all';
                renderArchiveView();
            });

            // 作品追加タブ補助
            document.getElementById('addTypeInput').addEventListener('change', e => {
                document.getElementById('addCourWrap').classList.toggle('hidden', e.target.value === 'Movie');
            });
            document.getElementById('addSetThisMonthBtn').addEventListener('click', () => {
                const now = new Date();
                document.getElementById('addWatchedAtInput').value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
            });
            document.getElementById('addImageUrlInput').addEventListener('input', e => {
                const url = e.target.value.trim();
                const wrap = document.getElementById('addImgPreviewWrap');
                const img = document.getElementById('addImgPreview');
                if (isValidHttpUrl(url)) {
                    img.src = url;
                    wrap.classList.remove('hidden');
                } else {
                    wrap.classList.add('hidden');
                }
            });
            document.getElementById('closeAddCandidatesBtn').addEventListener('click', () => {
                document.getElementById('addCandidateResults').classList.add('hidden');
            });

            document.getElementById('addTabAutoFetchBtn').addEventListener('click', async () => {
                const title = document.getElementById('addTitleInput').value.trim();
                if (!title) { showToast('先に作品タイトルを入力してください'); return; }
                const btn = document.getElementById('addTabAutoFetchBtn');
                const candBox = document.getElementById('addCandidateResults');
                const candGrid = document.getElementById('addCandidateGrid');
                btn.disabled = true; btn.textContent = '検索中...';
                try {
                    const cands = await fetchAniListCandidates(title);
                    if (cands.length > 0) {
                        candBox.classList.remove('hidden');
                        candGrid.innerHTML = '';
                        cands.forEach(c => {
                            const item = document.createElement('button');
                            item.type = 'button';
                            item.className = 'flex items-center gap-2.5 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 hover:border-amber-400 text-left transition-all';
                            item.innerHTML = `
                                <div class="w-10 aspect-[3/4] rounded-lg overflow-hidden bg-slate-800 shrink-0">
                                    ${c.imageUrl ? `<img src="${escapeHtml(c.imageUrl)}" loading="lazy" decoding="async" class="w-full h-full object-cover object-center">` : ''}
                                </div>
                                <div class="min-w-0 flex-1">
                                    <p class="text-xs font-extrabold truncate">${escapeHtml(c.title)}</p>
                                    <p class="text-[10px] text-slate-400 truncate">${c.seasonYear ? `${c.seasonYear}年${c.broadcastCour}` : ''}${c.episodes ? `・全${c.episodes}話` : ''}${c.studio ? `・${escapeHtml(c.studio)}` : ''}</p>
                                </div>
                            `;
                            item.addEventListener('click', () => {
                                if (c.title) document.getElementById('addTitleInput').value = c.title;
                                if (c.imageUrl) {
                                    document.getElementById('addImageUrlInput').value = c.imageUrl;
                                    document.getElementById('addImgPreview').src = c.imageUrl;
                                    document.getElementById('addImgPreviewWrap').classList.remove('hidden');
                                }
                                if (c.officialUrl) document.getElementById('addOfficialUrlInput').value = c.officialUrl;
                                if (c.episodes) document.getElementById('addTotalEpInput').value = c.episodes;
                                if (c.seasonYear) document.getElementById('addYearInput').value = c.seasonYear;
                                if (c.broadcastCour) document.getElementById('addCourInput').value = c.broadcastCour;
                                if (c.studio) document.getElementById('addStudioInput').value = c.studio;
                                if (c.genres.length > 0 && !document.getElementById('addTagsInput').value.trim()) {
                                    document.getElementById('addTagsInput').value = c.genres.join(', ');
                                }
                                document.getElementById('addRelationsJson').value = JSON.stringify(c.relations || []);
                                document.getElementById('addTypeInput').value = c.type;
                                document.getElementById('addCourWrap').classList.toggle('hidden', c.type === 'Movie');
                                candBox.classList.add('hidden');
                                showToast(`「${c.title}」の情報を反映しました`);
                            });
                            candGrid.appendChild(item);
                        });
                    } else {
                        candBox.classList.add('hidden');
                        showToast('一致する候補が見つかりませんでした');
                    }
                } catch (_) {
                    showToast('AniList APIとの通信に失敗しました');
                } finally {
                    btn.disabled = false;
                    btn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg><span>AniList候補を検索</span>`;
                }
            });

            document.getElementById('addTabForm').addEventListener('submit', e => {
                e.preventDefault();
                const title = document.getElementById('addTitleInput').value.trim();
                if (!title) return;
                const statusEl = document.querySelector('input[name="addStatus"]:checked');
                const status = statusEl ? statusEl.value : 'watching';
                const type = document.getElementById('addTypeInput').value;
                const tagsRaw = document.getElementById('addTagsInput').value;
                const tags = tagsRaw ? [...new Set(tagsRaw.split(/[,、\s]+/).map(t => t.replace(/^#/, '').trim()).filter(Boolean))] : [];
                let rels = [];
                try { rels = JSON.parse(document.getElementById('addRelationsJson').value || '[]'); } catch (_) {}

                const newAnime = hydrateAnime({
                    id: 'anime_' + Date.now(),
                    title,
                    status,
                    type,
                    source: 'ローカル追加',
                    totalEpisodes: document.getElementById('addTotalEpInput').value.trim(),
                    studio: document.getElementById('addStudioInput').value.trim(),
                    broadcastYear: document.getElementById('addYearInput').value.trim(),
                    broadcastCour: type === 'Movie' ? '' : document.getElementById('addCourInput').value,
                    watchedAt: document.getElementById('addWatchedAtInput').value.trim(),
                    tags,
                    imageUrl: document.getElementById('addImageUrlInput').value.trim(),
                    officialUrl: document.getElementById('addOfficialUrlInput').value.trim(),
                    relations: rels,
                    summary: document.getElementById('addSummaryInput').value.trim(),
                    manualTotal: (() => {
                        const v = parseFloat(document.getElementById('addManualTotalInput').value);
                        return (!isNaN(v) && v >= 0 && v <= 100) ? v : null;
                    })(),
                    scoreScale: document.getElementById('addScoreScaleSelect').value === '5' ? 5 : document.getElementById('addScoreScaleSelect').value === '50' ? 50 : 7
                });

                state.animes.unshift(newAnime);
                saveData();
                e.target.reset();
                document.getElementById('addRelationsJson').value = '[]';
                document.getElementById('addImgPreviewWrap').classList.add('hidden');
                showToast(`「${title}」を登録しました`);

                if (status === 'watching') switchMainTab('watching');
                else if (status === 'plan') switchMainTab('suggest');
                else openAnimeDetail(newAnime.id, 'archive');
            });

            // JSONバックアップ・復元・リセット
            document.getElementById('exportJsonBtn').addEventListener('click', exportBackupJson);
            document.getElementById('settingsExportJsonBtn').addEventListener('click', exportBackupJson);

            document.getElementById('importJsonInput').addEventListener('change', e => {
                importBackupJsonFile(e.target.files[0]);
                e.target.value = '';
            });
            document.getElementById('settingsImportJsonInput').addEventListener('change', e => {
                importBackupJsonFile(e.target.files[0]);
                e.target.value = '';
            });

            // Neon接続情報の保存・削除・表示切替・保存／復元
            document.getElementById('toggleNeonMaskBtn').addEventListener('click', () => {
                const inp = document.getElementById('neonConnInput');
                const btn = document.getElementById('toggleNeonMaskBtn');
                if (inp.type === 'password') {
                    inp.type = 'text';
                    btn.textContent = '隠す';
                } else {
                    inp.type = 'password';
                    btn.textContent = '表示';
                }
            });
            document.getElementById('saveNeonConnBtn').addEventListener('click', () => {
                const val = document.getElementById('neonConnInput').value.trim();
                if (!val) {
                    setNeonStatusMessage('接続文字列を入力してください。', 'warn');
                    return;
                }
                try {
                    getNeonHttpEndpoint(val);
                    localStorage.setItem(STORAGE_KEY_NEON_CONN, val);
                    updateBackupSettingsUI();
                    setNeonStatusMessage('接続情報をこのブラウザ内に保存しました。', 'success');
                    showToast('Neonの接続情報を保存しました');
                } catch (err) {
                    setNeonStatusMessage(err.message, 'error');
                }
            });
            document.getElementById('clearNeonConnBtn').addEventListener('click', () => {
                try {
                    localStorage.removeItem(STORAGE_KEY_NEON_CONN);
                } catch (_) {}
                document.getElementById('neonConnInput').value = '';
                updateBackupSettingsUI();
                setNeonStatusMessage('接続情報を削除しました。ブラウザの保存のみで動作します。', 'info');
                showToast('Neonの接続情報を削除しました');
            });
            document.getElementById('neonSaveBtn').addEventListener('click', saveBackupToNeon);
            document.getElementById('neonLoadBtn').addEventListener('click', loadBackupFromNeon);

            // GitHub同期：トークンの保存・削除・表示切替・保存／復元
            document.getElementById('toggleGithubMaskBtn').addEventListener('click', () => {
                const inp = document.getElementById('githubTokenInput');
                const btn = document.getElementById('toggleGithubMaskBtn');
                if (inp.type === 'password') {
                    inp.type = 'text';
                    btn.textContent = '隠す';
                } else {
                    inp.type = 'password';
                    btn.textContent = '表示';
                }
            });
            document.getElementById('saveGithubTokenBtn').addEventListener('click', () => {
                const val = document.getElementById('githubTokenInput').value.trim();
                if (!val) {
                    setGithubStatusMessage('トークンを入力してください。', 'warn');
                    return;
                }
                if (!/^(github_pat_|ghp_)/.test(val)) {
                    setGithubStatusMessage('トークンの形式が違うようです（github_pat_ で始まるものを貼ってください）。', 'error');
                    return;
                }
                try { localStorage.setItem(STORAGE_KEY_GITHUB_TOKEN, val); } catch (_) {}
                try { localStorage.removeItem(STORAGE_KEY_GITHUB_LAST_HASH); } catch (_) {}
                refreshGithubSettingsUI();
                setGithubStatusMessage('トークンをこのブラウザ内に保存しました。GitHubの最新データを確認します。', 'success');
                showToast('GitHubトークンを保存しました');
                pullFromGithub({ manual: false });
            });
            document.getElementById('clearGithubTokenBtn').addEventListener('click', () => {
                try {
                    localStorage.removeItem(STORAGE_KEY_GITHUB_TOKEN);
                    localStorage.removeItem(STORAGE_KEY_GITHUB_LAST_HASH);
                } catch (_) {}
                document.getElementById('githubTokenInput').value = '';
                refreshGithubSettingsUI();
                setGithubStatusMessage('トークンを削除しました。ブラウザの保存のみで動作します。', 'info');
                showToast('GitHubトークンを削除しました');
            });
            document.getElementById('githubSaveBtn').addEventListener('click', saveBackupToGithub);
            document.getElementById('githubLoadBtn').addEventListener('click', loadBackupFromGithub);

            document.getElementById('resetDataBtn').addEventListener('click', () => {
                openConfirm('初期データへリセット', 'ブラウザ内の編集内容を破棄し、初期スライドデータに戻しますか？', () => {
                    state.animes = INITIAL_ANIMES.map(hydrateAnime);
                    saveData();
                    switchMainTab('watching');
                    showToast('初期データに戻しました');
                });
            });

            // サジェスト：AniListおすすめ取得
            document.getElementById('fetchRecommendBtn').addEventListener('click', async () => {
                const btn = document.getElementById('fetchRecommendBtn');
                btn.disabled = true;
                btn.textContent = '取得中...';
                try {
                    const profile = getYokotaTasteProfile();
                    state.recommendations = await fetchAniListRecommendations(profile);
                    renderRecommendGrid();
                    showToast(`${state.recommendations.length}件のおすすめ候補を取得しました`);
                } catch (_) {
                    showToast('おすすめの取得に失敗しました');
                } finally {
                    btn.disabled = false;
                    btn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg><span>おすすめを取得 / 更新</span>`;
                }
            });

            // 詳細画面の操作
            document.getElementById('backFromDetailBtn').addEventListener('click', () => switchMainTab(state.previousTab || 'archive'));
            document.getElementById('detailStatusSelect').addEventListener('change', e => {
                const anime = state.animes.find(a => a.id === state.currentAnimeId);
                if (!anime) return;
                anime.status = e.target.value;
                saveData();
                updateNavBadges();
                showToast('視聴ステータスを変更しました');
            });
            document.getElementById('openYokotaFromDetailBtn').addEventListener('click', () => openYokotaModal(state.currentAnimeId));
            document.getElementById('openOtherReviewsBtn').addEventListener('click', () => openOtherReviewsModal(state.currentAnimeId));
            document.getElementById('editYokotaFromTabBtn').addEventListener('click', () => openYokotaModal(state.currentAnimeId));
            document.getElementById('editAnimeMetaBtn').addEventListener('click', () => {
                const anime = state.animes.find(a => a.id === state.currentAnimeId);
                if (anime) openAnimeEditModal(anime);
            });
            document.getElementById('detailAutoFetchBtn').addEventListener('click', async () => {
                const anime = state.animes.find(a => a.id === state.currentAnimeId);
                if (!anime) return;
                const btn = document.getElementById('detailAutoFetchBtn');
                btn.disabled = true; btn.textContent = '取得中...';
                try {
                    const cands = await fetchAniListCandidates(anime.title);
                    if (cands.length > 0) {
                        const info = cands[0];
                        if (!isValidHttpUrl(anime.imageUrl) && info.imageUrl) anime.imageUrl = info.imageUrl;
                        if (!isValidHttpUrl(anime.officialUrl) && info.officialUrl) anime.officialUrl = info.officialUrl;
                        if (!anime.studio && info.studio) anime.studio = info.studio;
                        if (!anime.totalEpisodes && info.episodes) anime.totalEpisodes = info.episodes;
                        if (!anime.bannerImage && info.bannerImage) anime.bannerImage = info.bannerImage;
                        if ((!anime.relations || anime.relations.length === 0) && info.relations.length > 0) anime.relations = info.relations;
                        saveData();
                        renderDetailView();
                        showToast('AniListから作品情報を補完しました');
                    } else {
                        showToast('一致する情報が見つかりませんでした');
                    }
                } catch (_) {
                    showToast('通信エラーが発生しました');
                } finally {
                    btn.disabled = false; btn.textContent = 'AniList情報を補完';
                }
            });

            document.getElementById('copyAllReviewsBtn').addEventListener('click', () => {
                const anime = state.animes.find(a => a.id === state.currentAnimeId);
                if (!anime) return;
                const m = calcAnimeMetrics(anime);
                const lines = [
                    `【${anime.title}】総合: ${m.total100 !== null ? m.total100.toFixed(1) : '-'}/100`,
                    anime.summary ? `\n■ 総評\n${anime.summary}` : '',
                    '\n■ 各話感想',
                    ...(anime.episodes || []).map(e => `${e.label} (${typeof e.score === 'number' ? e.score + '点' : '未採点'}${isGodEpisode(e, anime.scoreScale) ? ' ★神回' : ''})\n${e.review}`)
                ];
                const ta = document.createElement('textarea');
                ta.value = lines.filter(Boolean).join('\n\n');
                ta.style.position = 'fixed'; ta.style.opacity = '0';
                document.body.appendChild(ta); ta.select();
                try { document.execCommand('copy'); showToast('感想全文をコピーしました'); } catch (_) { showToast('コピーに失敗しました'); }
                document.body.removeChild(ta);
            });

            document.getElementById('deleteAnimeBtn').addEventListener('click', () => {
                const anime = state.animes.find(a => a.id === state.currentAnimeId);
                if (!anime) return;
                openConfirm('作品の削除', `「${anime.title}」とすべての感想を削除しますか？`, () => {
                    state.animes = state.animes.filter(a => a.id !== anime.id);
                    saveData();
                    switchMainTab('archive');
                    showToast(`「${anime.title}」を削除しました`);
                });
            });

            document.querySelectorAll('.detail-tab-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    state.detailTab = btn.dataset.detailTab;
                    updateDetailSubTabs();
                });
            });

            document.getElementById('epScoreFilter').addEventListener('change', e => {
                state.epScoreFilter = e.target.value;
                const anime = state.animes.find(a => a.id === state.currentAnimeId);
                if (anime) renderEpisodesList(anime);
            });
            document.getElementById('toggleEpOrderBtn').addEventListener('click', e => {
                state.epOrderAsc = !state.epOrderAsc;
                e.target.textContent = state.epOrderAsc ? '話数：昇順 ↑' : '話数：降順 ↓';
                const anime = state.animes.find(a => a.id === state.currentAnimeId);
                if (anime) renderEpisodesList(anime);
            });

            // 総評編集
            document.getElementById('toggleEditSummaryBtn').addEventListener('click', () => {
                document.getElementById('summaryDisplay').classList.add('hidden');
                document.getElementById('summaryEditorWrap').classList.remove('hidden');
            });
            document.getElementById('cancelSummaryBtn').addEventListener('click', () => {
                document.getElementById('summaryDisplay').classList.remove('hidden');
                document.getElementById('summaryEditorWrap').classList.add('hidden');
            });
            document.getElementById('saveSummaryBtn').addEventListener('click', () => {
                const anime = state.animes.find(a => a.id === state.currentAnimeId);
                if (!anime) return;
                anime.summary = document.getElementById('summaryTextarea').value.trim();
                saveData();
                renderSummaryTab(anime);
                showToast('総評を保存しました');
            });

            // 各話ボトムシート
            document.getElementById('addEpisodeBtn').addEventListener('click', () => openEpisodeModal(null));
            document.getElementById('emptyAddEpBtn').addEventListener('click', () => openEpisodeModal(null));
            document.getElementById('epBestToggleBtn').addEventListener('click', () => {
                state.selectedEpIsBest = !state.selectedEpIsBest;
                updateEpBestToggleUI();
            });
            const epScore50El = document.getElementById('epScore50Input');
            if (epScore50El) epScore50El.addEventListener('input', e => {
                const v = parseFloat(e.target.value);
                state.selectedPickerScore = isNaN(v) ? null : Math.min(50, Math.max(0, v));
            });
            const addTypeSel = document.getElementById('addTypeInput');
            if (addTypeSel) addTypeSel.addEventListener('change', () => {
                const s = document.getElementById('addScoreScaleSelect');
                if (addTypeSel.value === 'Movie') s.value = '50';
                else if (s.value === '50') s.value = '7';
            });
            const editTypeSel = document.getElementById('editAnimeType');
            if (editTypeSel) editTypeSel.addEventListener('change', () => {
                const s = document.getElementById('editAnimeScoreScale');
                if (editTypeSel.value === 'Movie') s.value = '50';
                else if (s.value === '50') s.value = '7';
            });
            document.getElementById('episodeForm').addEventListener('submit', e => {
                e.preventDefault();
                const anime = state.animes.find(a => a.id === state.currentAnimeId);
                if (!anime) return;
                const editId = document.getElementById('editEpisodeId').value;
                const label = document.getElementById('epLabelInput').value.trim();
                const review = document.getElementById('epReviewInput').value.trim();
                if (!label || !review) return;

                const epObj = {
                    id: editId || ('ep_' + Date.now()),
                    num: parseEpNum(label),
                    label,
                    score: state.selectedPickerScore,
                    isBest: state.selectedEpIsBest,
                    scoreNote: document.getElementById('epScoreNoteInput').value.trim() || undefined,
                    plot: document.getElementById('epPlotInput').value.trim() || undefined,
                    review
                };

                if (editId) {
                    const idx = anime.episodes.findIndex(x => x.id === editId);
                    if (idx >= 0) anime.episodes[idx] = epObj;
                } else {
                    anime.episodes.push(epObj);
                }
                saveData();
                closeModal('episodeModal');
                renderCurrentView();
                showToast(`${label} の感想を保存しました`);
            });

            // クイック記録ボトムシート
            document.getElementById('quickBestToggleBtn').addEventListener('click', () => {
                state.quickRecordIsBest = !state.quickRecordIsBest;
                updateQuickBestToggleUI();
            });
            document.getElementById('quickRecordForm').addEventListener('submit', e => {
                e.preventDefault();
                const anime = state.animes.find(a => a.id === state.quickRecordAnimeId && a.status === 'watching');
                if (!anime) {
                    closeModal('quickRecordModal');
                    showToast('視聴中の作品が見つかりませんでした');
                    return;
                }
                const epNum = parseInt(document.getElementById('quickEpNumInput').value, 10);
                const review = document.getElementById('quickReviewInput').value.trim();
                if (isNaN(epNum) || epNum < 1 || !review) return;

                const epObj = {
                    id: 'ep_' + Date.now(),
                    num: epNum,
                    label: `${epNum}話`,
                    score: state.quickRecordScore,
                    isBest: state.quickRecordIsBest,
                    author: '横田',
                    review
                };
                anime.episodes.push(epObj);
                saveData();
                closeModal('quickRecordModal');
                renderWatchingView();
                updateNavBadges();
                showToast(`${anime.title} ${epNum}話を記録しました`);

                // 最終話に達した場合はステータス変更を提案するだけ（自動変更はしない）
                const totalEpNum = parseInt(anime.totalEpisodes, 10) || 0;
                const maxAfter = anime.episodes.reduce((max, ep) => {
                    const n = ep.num ?? parseEpNum(ep.label);
                    return (typeof n === 'number' && !isNaN(n) && n < 9999 && n > max) ? n : max;
                }, 0);
                if (totalEpNum > 0 && (epNum >= totalEpNum || maxAfter >= totalEpNum || anime.episodes.length >= totalEpNum)) {
                    openFinalEpSuggestModal(anime, epNum);
                }
            });

            // 最終話提案モーダルから「視聴完了に変更する」を選んだ場合のみ変更
            document.getElementById('finalEpMarkCompletedBtn').addEventListener('click', () => {
                const anime = state.animes.find(a => a.id === state.finalEpSuggestAnimeId);
                state.finalEpSuggestAnimeId = null;
                closeModal('finalEpSuggestModal');
                if (!anime) return;
                anime.status = 'completed';
                if (!anime.watchedAt) {
                    const now = new Date();
                    anime.watchedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                }
                saveData();
                renderWatchingView();
                updateNavBadges();
                showToast(`「${anime.title}」を視聴完了に変更しました。横田式17項目を採点できます`);
                openYokotaModal(anime.id);
            });

            // 横田式17項目保存
            document.getElementById('yokotaForm').addEventListener('submit', e => {
                e.preventDefault();
                const anime = state.animes.find(a => a.id === state.editingYokotaAnimeId);
                if (!anime) return;
                anime.yokota = readYokotaFormValues();
                saveData();
                closeModal('yokotaModal');
                renderCurrentView();
                showToast(`「${anime.title}」の横田式採点を保存しました`);
            });

            // 作品情報編集保存
            document.getElementById('animeEditForm').addEventListener('submit', e => {
                e.preventDefault();
                const id = document.getElementById('editAnimeId').value;
                const anime = state.animes.find(a => a.id === id);
                if (!anime) return;
                anime.title = document.getElementById('editAnimeTitle').value.trim() || anime.title;
                anime.type = document.getElementById('editAnimeType').value;
                anime.totalEpisodes = document.getElementById('editAnimeTotalEp').value.trim();
                anime.broadcastYear = document.getElementById('editAnimeYear').value.trim();
                anime.broadcastCour = anime.type === 'Movie' ? '' : document.getElementById('editAnimeCour').value;
                anime.watchedAt = document.getElementById('editAnimeWatchedAt').value.trim();
                anime.studio = document.getElementById('editAnimeStudio').value.trim();
                const tagsRaw = document.getElementById('editAnimeTags').value;
                anime.tags = tagsRaw ? [...new Set(tagsRaw.split(/[,、\s]+/).map(t => t.replace(/^#/, '').trim()).filter(Boolean))] : [];
                anime.imageUrl = document.getElementById('editAnimeImageUrl').value.trim();
                anime.officialUrl = document.getElementById('editAnimeOfficialUrl').value.trim();
                const mtVal = parseFloat(document.getElementById('editAnimeManualTotal').value);
                anime.manualTotal = (!isNaN(mtVal) && mtVal >= 0 && mtVal <= 100) ? mtVal : null;
                const newScaleVal = document.getElementById('editAnimeScoreScale').value;
                const newScale = newScaleVal === '5' ? 5 : newScaleVal === '50' ? 50 : 7;
                const oldScale = anime.scoreScale === 5 ? 5 : anime.scoreScale === 50 ? 50 : 7;
                if ((oldScale === 50) !== (newScale === 50)) {
                    (anime.episodes || []).forEach(e => {
                        if (typeof e.score === 'number' && !isNaN(e.score)) e.score = Math.round((e.score * newScale / oldScale) * 10) / 10;
                    });
                }
                anime.scoreScale = newScale;
                saveData();
                closeModal('animeModal');
                renderDetailView();
                showToast('作品情報を更新しました');
            });

            // 確認ダイアログOK
            document.getElementById('confirmOkBtn').addEventListener('click', () => {
                const fn = state.pendingConfirmAction;
                state.pendingConfirmAction = null;
                state.pendingConfirmCancel = null;
                closeModal('confirmModal');
                if (typeof fn === 'function') fn();
            });

            // モーダル閉じる系
            document.querySelectorAll('.close-modal-btn').forEach(btn => {
                btn.addEventListener('click', () => closeModal(btn.dataset.target));
            });
            ['episodeModal', 'yokotaModal', 'animeModal', 'confirmModal', 'otherReviewsModal', 'quickRecordModal', 'finalEpSuggestModal', 'settingsModal'].forEach(id => {
                document.getElementById(id).addEventListener('click', e => {
                    if (e.target.id === id) closeModal(id);
                });
            });
            document.addEventListener('keydown', e => {
                if (e.key === 'Escape') {
                    ['episodeModal', 'yokotaModal', 'animeModal', 'confirmModal', 'otherReviewsModal', 'quickRecordModal', 'finalEpSuggestModal', 'settingsModal'].forEach(closeModal);
                }
            });
        }

        /**
         * ============================================================
         * 初期化
         * ============================================================
         */
        function bootAniNote() {
            const savedTheme = localStorage.getItem(STORAGE_KEY_THEME);
            if (savedTheme === 'light') document.documentElement.classList.remove('dark');
            else document.documentElement.classList.add('dark');

            loadData();
            initEvents();
            switchMainTab('watching');
            pullFromGithub({ manual: false });
        }

        if (document.readyState === 'loading') {
            window.addEventListener('DOMContentLoaded', bootAniNote);
        } else {
            bootAniNote();
        }
    