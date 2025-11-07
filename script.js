
const statNames = [
    { key: 'hp', label: 'HP' },
    { key: 'speed', label: 'Speed' },
    { key: 'special-attack', label: 'Special Attack' },
    { key: 'special-defense', label: 'Special Defense' },
    { key: 'attack', label: 'Physical Attack' },
    { key: 'defense', label: 'Physical Defense' }
];

const pokemonNameEl = document.getElementById('pokemon-name');
const pokemonImgEl = document.getElementById('pokemon-img');
const statListEl = document.getElementById('stat-list');


const scoreEl = document.getElementById('score');
const nextBtn = document.getElementById('next-btn');
const summaryListEl = document.getElementById('summary-list');
const leaderboardEl = document.getElementById('leaderboard');


let totalScore = 0;
let currentStats = null;
let round = 0;
const maxRounds = 6;
let pickedStats = [];
// Game mode selection (default: any)
const modeSelect = document.getElementById('mode-select');
let selectedMode = (modeSelect && modeSelect.value) || 'any';
if (modeSelect) {
    modeSelect.addEventListener('change', (e) => {
        selectedMode = e.target.value;
        // restart the game when mode changes
        resetGame();
    });
}

const GEN_RANGES = {
    gen1: [1, 151],
    gen2: [152, 251],
    gen3: [252, 386],
    gen4: [387, 493],
    gen5: [494, 649],
    gen6: [650, 721],
    gen7: [722, 809],
    gen8: [810, 898]
};

// Add any extra form names (exact API 'pokemon.name' entries) to include as "mega" for Only-Mega mode.
// Example: ['groudon-primal', 'kyogre-primal', 'greninja-ash']
// If you have Pokemon ZA forms, add their API names here (lowercase, dash-separated as in PokeAPI).
// Known official Mega/Primal/Ash form API names (lowercase, dash-separated as used by PokeAPI).
// This list restores the standard megas so 'Only Mega' mode includes them even without the UI.
const KNOWN_MEGA_NAMES = [
    'venusaur-mega','charizard-mega-x','charizard-mega-y','blastoisemega','blastoise-mega','beedrill-mega','pidgeot-mega',
    'alakazam-mega','slowbro-mega','gengar-mega','kangaskhan-mega','pinsir-mega','gyarados-mega','aerodactyl-mega',
    'mewtwo-mega-x','mewtwo-mega-y','ampharos-mega','scizor-mega','heracross-mega','houndoom-mega','tyranitar-mega',
    'sceptile-mega','blaziken-mega','swampert-mega','gardevoir-mega','sableye-mega','mawile-mega','aggron-mega',
    'medicham-mega','manectric-mega','banette-mega','absol-mega','garchomp-mega','lucario-mega','abomasnow-mega',
    'latias-mega','latios-mega','rayquaza-mega','lopunny-mega','gallade-mega','audino-mega','sharpedo-mega',
    'slowking-mega','steelix-mega','porygon-z-mega','metagross-mega','kyogre-primal','groudon-primal','rayquaza-mega',
    'pinsir-mega','diancie-mega','hoopa-unbound','meowstic-mega' /* placeholders - adjust names if different in API */
];

// Built-in local forms (so the game works offline or for custom forms).
// You can edit these entries to adjust stats or images. 'apiName' should be lowercase dash-separated.
const LOCAL_FORMS = [
    {
        apiName: 'groudon-primal',
        displayName: 'Groudon (Primal)',
        image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/383.png',
        stats: { hp: 100, attack: 180, defense: 160, 'special-attack': 150, 'special-defense': 90, speed: 90 }
    },
    {
        apiName: 'kyogre-primal',
        displayName: 'Kyogre (Primal)',
        image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/382.png',
        stats: { hp: 100, attack: 150, defense: 90, 'special-attack': 180, 'special-defense': 160, speed: 90 }
    },
    {
        apiName: 'greninja-ash',
        displayName: 'Greninja (Ash)',
        image: 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/658.png',
        stats: { hp: 72, attack: 95, defense: 67, 'special-attack': 103, 'special-defense': 71, speed: 122 }
    }
];

// Ensure LOCAL_FORMS apiNames are included in EXTRA_MEGA_NAMES so they are considered mega forms.
let EXTRA_MEGA_NAMES = Array.from(new Set([...(KNOWN_MEGA_NAMES || []), ...LOCAL_FORMS.map(f => f.apiName)]));

function getRandomPokemonId(mode = 'any') {
    if (mode && mode.startsWith('gen') && GEN_RANGES[mode]) {
        const [min, max] = GEN_RANGES[mode];
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }
    // default full national dex
    return Math.floor(Math.random() * 898) + 1;
}

// Keep the last fetched pokemon full data so we can pick better sprites later
let lastFetchedPokemonData = null;

function getBestSprite(pokemonData) {
    if (!pokemonData || !pokemonData.sprites) return '';
    const s = pokemonData.sprites;
    // official-artwork
    try {
        if (s.other && s.other['official-artwork'] && s.other['official-artwork'].front_default) return s.other['official-artwork'].front_default;
    } catch (e) {}
    // dream_world
    try {
        if (s.other && s.other.dream_world && s.other.dream_world.front_default) return s.other.dream_world.front_default;
    } catch (e) {}
    // home (some newer sprites)
    try {
        if (s.other && s.other.home && s.other.home.front_default) return s.other.home.front_default;
    } catch (e) {}
    // default front
    if (s.front_default) return s.front_default;
    // front_shiny as fallback
    if (s.front_shiny) return s.front_shiny;
    // last resort: return empty string
    return '';
}

async function fetchPokemon() {
    const mode = selectedMode || 'any';
    const maxAttempts = 250; // try several times to find a Pokémon matching the mode
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        // If only-mega mode, allow picking from LOCAL_FORMS directly sometimes for faster/guaranteed inclusion
        if (mode === 'only-mega' && LOCAL_FORMS.length && Math.random() < 0.35) {
            // pick a random local form
            const lf = LOCAL_FORMS[Math.floor(Math.random() * LOCAL_FORMS.length)];
            // build a minimal Pokemon-like object
            return {
                name: lf.displayName,
                sprites: { other: { 'official-artwork': { front_default: lf.image } } },
                stats: [
                    { stat: { name: 'hp' }, base_stat: lf.stats.hp },
                    { stat: { name: 'attack' }, base_stat: lf.stats.attack },
                    { stat: { name: 'defense' }, base_stat: lf.stats.defense },
                    { stat: { name: 'special-attack' }, base_stat: lf.stats['special-attack'] },
                    { stat: { name: 'special-defense' }, base_stat: lf.stats['special-defense'] },
                    { stat: { name: 'speed' }, base_stat: lf.stats.speed }
                ],
                species: { name: lf.apiName, url: '' }
            };
        }
        const id = getRandomPokemonId(mode);
        const url = `https://pokeapi.co/api/v2/pokemon/${id}`;
        try {
            const res = await fetch(url);
            if (!res.ok) continue;
            const data = await res.json();

            // Mode filters
            if (mode === 'only-mega') {
                // Use the species endpoint to find Mega varieties (reliable).
                try {
                    const speciesUrl = data.species && data.species.url;
                    if (!speciesUrl) continue;
                    const sRes = await fetch(speciesUrl);
                    if (!sRes.ok) continue;
                    const sData = await sRes.json();
                    const megaVarieties = (sData.varieties || []).filter(v => {
                        const n = (v.pokemon && v.pokemon.name) || '';
                        // match 'mega' or 'primal' as separate tokens, or forms that are Ash variants (e.g. 'greninja-ash')
                        // Use word boundaries to avoid matching names like 'meganium'. Also match '-ash' suffix or 'ash-' prefix.
                        const patternMatch = (/\bmega\b|\bprimal\b|(^ash-)|(-ash$)/i).test(n);
                        const explicitMatch = EXTRA_MEGA_NAMES.includes(n.toLowerCase());
                        return patternMatch || explicitMatch;
                    });
                    if (!megaVarieties.length) continue;
                    // pick a random mega variety and return its pokemon data
                    const chosen = megaVarieties[Math.floor(Math.random() * megaVarieties.length)];
                    const vRes = await fetch(chosen.pokemon.url);
                    if (!vRes.ok) continue;
                    const vData = await vRes.json();
                    return vData;
                } catch (err) {
                    continue;
                }
            }

            // If generation mode (gen1..gen8) we already limited id range in getRandomPokemonId
            // For 'any' or matching modes, return the first valid data
            return data;
        } catch (err) {
            // network error or JSON parse problem, try again
            continue;
        }
    }
    // fallback: return null if no matching pokemon found within attempts
    return null;
}




function showStats(stats, revealStatKey = null) {
    statListEl.innerHTML = '';
    currentStats = {};
    statNames.forEach(stat => {
        const statObj = stats.find(s => s.stat.name === stat.key);
        const value = statObj ? statObj.base_stat : 0;
        currentStats[stat.key] = value;
        const li = document.createElement('li');
        li.className = 'stat-item';
        if (pickedStats.includes(stat.key)) {
            li.classList.add('picked');
            li.style.pointerEvents = 'none';
            li.textContent = `${stat.label}`;
        } else if (stat.key === revealStatKey) {
            li.textContent = `${stat.label}: ${value}`;
            li.style.background = '#ffd700';
            li.style.cursor = 'default';
        } else {
            li.textContent = `${stat.label}`;
            li.style.cursor = 'pointer';
            li.onclick = () => selectStat(stat.key);
        }
        statListEl.appendChild(li);
    });
}





let statChosenThisRound = false;
let summaryData = [];


function selectStat(statKey) {
    if (pickedStats.includes(statKey) || statChosenThisRound) return;
    pickedStats.push(statKey);
    statChosenThisRound = true;
    const value = currentStats[statKey];
    totalScore += value;
    scoreEl.textContent = totalScore;
    showStats(Object.entries(currentStats).map(([key, val]) => ({stat: {name: key}, base_stat: val})), statKey);
    nextBtn.style.display = 'inline-block';

    // Add to summary
    // Store all stat values for this Pokémon
    const allStats = { ...currentStats };
    summaryData.push({
        round,
        statKey,
        statLabel: statNames.find(s => s.key === statKey).label,
        value,
        allStats,
        pokemonImg: pokemonImgEl.src || getBestSprite(lastFetchedPokemonData) || '',
        pokemonName: pokemonNameEl.textContent
    });
    renderSummary();
}


function renderSummary() {
    summaryListEl.innerHTML = '';
    // Stat order for grid: top row [HP, Speed, Special Attack], bottom row [Special Defense, Physical Attack, Physical Defense]
    const statGridOrder = [
        ['hp', 'speed', 'special-attack'],
        ['special-defense', 'attack', 'defense']
    ];
    const statKeyToLabel = Object.fromEntries(statNames.map(s => [s.key, s.label]));

    // Create grid cells
    statGridOrder.flat().forEach(statKey => {
        const section = document.createElement('div');
        section.className = 'summary-category';
        // Header
        const header = document.createElement('div');
        header.style.fontSize = '1.1em';
        header.style.color = '#ffd700';
        header.style.marginBottom = '6px';
        header.innerHTML = `<b>${statKeyToLabel[statKey]}</b>`;
        section.appendChild(header);
        // List all chosen Pokémon and their stat value for this category
        summaryData.forEach(item => {
            const row = document.createElement('div');
            row.className = 'stat-row';
            const img = document.createElement('img');
            img.src = item.pokemonImg || getBestSprite(lastFetchedPokemonData) || '';
            img.alt = item.pokemonName;
            img.style.width = '32px';
            img.style.height = '32px';
            img.style.objectFit = 'contain';
            img.style.borderRadius = '6px';
            img.style.marginRight = '8px';
            const name = document.createElement('span');
            name.style.fontWeight = 'bold';
            name.style.color = '#ffd700';
            name.style.marginRight = '6px';
            name.textContent = item.pokemonName;
            const value = document.createElement('span');
            value.style.color = statKey === item.statKey ? '#ffd700' : '#aaa';
            value.style.fontWeight = statKey === item.statKey ? 'bold' : 'normal';
            value.textContent = `: ${item.allStats[statKey]}`;
            row.appendChild(img);
            row.appendChild(name);
            row.appendChild(value);
            section.appendChild(row);
        });
        summaryListEl.appendChild(section);
    });
}





const playAgainBtn = document.getElementById('play-again-btn');


async function nextPokemon() {
    statChosenThisRound = false;
    if (round >= maxRounds) {
        pokemonNameEl.textContent = 'Game Over!';
        pokemonImgEl.style.display = 'none';
        statListEl.innerHTML = '';
        nextBtn.style.display = 'none';
        playAgainBtn.style.display = 'inline-block';
        updateLeaderboard(totalScore);
        renderLeaderboard();
        leaderboardEl.style.display = 'block';
        return;
    }
    nextBtn.style.display = 'none';
    playAgainBtn.style.display = 'none';
    leaderboardEl.style.display = 'none';
    pokemonNameEl.textContent = 'Loading...';
    pokemonImgEl.style.display = 'none';
    statListEl.innerHTML = '';
    const data = await fetchPokemon();
    if (!data) {
        pokemonNameEl.textContent = 'Failed to load Pokemon.';
        return;
    }
    round++;
    pokemonNameEl.textContent = `Pokemon ${round}: ` + data.name.charAt(0).toUpperCase() + data.name.slice(1);
    // store fetched data and pick the best sprite available
    lastFetchedPokemonData = data;
    const best = getBestSprite(data);
    pokemonImgEl.src = best || '';
    pokemonImgEl.style.display = best ? 'block' : 'none';
    showStats(data.stats);
}

nextBtn.onclick = nextPokemon;






function resetGame() {
    totalScore = 0;
    round = 0;
    pickedStats = [];
    statChosenThisRound = false;
    summaryData = [];
    scoreEl.textContent = totalScore;
    summaryListEl.innerHTML = '';
    playAgainBtn.style.display = 'none';
    leaderboardEl.style.display = 'none';
    nextPokemon();
}

function updateLeaderboard(score) {
    let leaderboard = JSON.parse(localStorage.getItem('poke_leaderboard') || '[]');
    leaderboard.push({ score, date: new Date().toLocaleString() });
    leaderboard.sort((a, b) => b.score - a.score);
    leaderboard = leaderboard.slice(0, 5); // Top 5
    localStorage.setItem('poke_leaderboard', JSON.stringify(leaderboard));
}

function renderLeaderboard() {
    let leaderboard = JSON.parse(localStorage.getItem('poke_leaderboard') || '[]');
    leaderboardEl.innerHTML = '<h2 style="color:#ffd700; font-size:2em; margin-bottom:12px;">Leaderboard</h2>';
    if (leaderboard.length === 0) {
        leaderboardEl.innerHTML += '<div style="color:#fff; font-size:1.2em;">No scores yet.</div>';
        return;
    }
    const list = document.createElement('ol');
    list.style.fontSize = '1.4em';
    list.style.color = '#ffd700';
    leaderboard.forEach((entry, i) => {
        const li = document.createElement('li');
        li.innerHTML = `<b>${entry.score}</b> <span style="color:#aaa; font-size:0.8em;">(${entry.date})</span>`;
        list.appendChild(li);
    });
    leaderboardEl.appendChild(list);
}

window.onload = () => {
    resetGame();
};

playAgainBtn.onclick = resetGame;

// --- Game Loop ---
function gameLoop() {
    if (isGameOver) {
        // If game is over, stop the loop.
        // requestAnimationFrame will not be called again until restart.
        return; 
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    lanes.forEach(lane => {
        lane.update();
        lane.draw();
    });

    // Explicitly draw the player here.
    // Use the image if loaded, otherwise draw a green square.
    if (assetsLoaded && playerImage.complete && playerImage.naturalWidth !== 0) {
        ctx.drawImage(playerImage, player.x, player.y, player.width, player.height);
    } else {
        ctx.fillStyle = 'green'; // Fallback color
        ctx.fillRect(player.x, player.y, player.width, player.height);
    }

    // Check for collisions
    const playerVisualLaneIndex = Math.floor((canvas.height - player.y) / TILE_SIZE);
    const playerCurrentLane = lanes[lanes.length - 1 - playerVisualLaneIndex];

    if (playerCurrentLane) {
        if (playerCurrentLane.type === 'road') {
            let collision = false;
            playerCurrentLane.obstacles.forEach(obstacle => {
                if (checkCollision(player, obstacle, playerCurrentLane.y)) {
                    collision = true;
                }
            });
            if (collision) {
                 isGameOver = true;
                 gameOverMessage.classList.remove('hidden');
                 return;
            }
        }
    } else {
        isGameOver = true;
        gameOverMessage.classList.remove('hidden');
        return;
    }

    if (player.y + player.height > canvas.height + TILE_SIZE / 2) { // Fell off bottom
        isGameOver = true;
        gameOverMessage.classList.remove('hidden');
        return;
    }

    // Continue the loop
    requestAnimationFrame(gameLoop);
}

// --- Input Handling ---
document.addEventListener('keydown', (e) => {
    if (isGameOver) {
        if (e.key === 'r' || e.key === 'R') {
            initGame();
            requestAnimationFrame(gameLoop); // Start a new game loop
        }
        return;
    }

    if (!assetsLoaded) return; // Prevent movement before game starts

    switch (e.key) {
        case 'ArrowUp':
            player.y -= player.speed;
            player.currentLaneIndex++;

            if (player.y < canvas.height / 3) {
                lanes.forEach(lane => lane.y += TILE_SIZE);
                player.y += TILE_SIZE;
                addRandomLaneAtTop();
            }
            score++;
            scoreDisplay.textContent = `Score: ${score}`;
            break;

        case 'ArrowDown':
            if (player.currentLaneIndex > 0) { // Can only move down if not on starting lane
                player.y += player.speed;
                player.currentLaneIndex--;
            }
            break;

        case 'ArrowLeft':
            player.x = Math.max(0, player.x - player.speed);
            break;
        case 'ArrowRight':
            player.x = Math.min(canvas.width - player.width, player.x + player.speed);
            break;
    }
});

// --- Asset Loading ---
playerImage.onload = () => {
    assetsLoaded = true;
    loadingMessage.classList.add('hidden');
    resizeGame(); // Setup game dimensions and state
    requestAnimationFrame(gameLoop); // Start the game loop only after assets are ready
};

playerImage.onerror = () => {
    console.error("Failed to load player image. Falling back to green square.");
    loadingMessage.textContent = "Error loading player image. Using fallback square.";
    // Still set assetsLoaded to true so the game can at least start with a square
    assetsLoaded = true; 
    setTimeout(() => loadingMessage.classList.add('hidden'), 3000); // Hide message after a delay
    resizeGame();
    requestAnimationFrame(gameLoop); // Start the game loop even if image failed
};

// --- Event Listeners ---
window.addEventListener('resize', resizeGame);

// Initial setup is triggered by playerImage.onload