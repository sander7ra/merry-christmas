// Sprites: cada temporizador conserva su propio elemento.
const characterLayer = document.getElementById("character-layer");
let activeCharacter = null;
let activeCharacterPosition = "right";

// Nuevas expresiones de Samael: si todavía no dibujaste el PNG,
// usamos una de las siete poses originales hasta que lo añadas.
const samaelFallbacks = Object.freeze({
    sleepy: "neutral", nervous: "pensative", embarrassed: "dreamy",
    excited: "happy", focused: "pensative", confused: "shock",
    smug: "happy", laughing: "happy", sad: "crying",
    determined: "neutral", relieved: "happy", soft_smile: "dreamy",
    pout: "angry", worried: "pensative", blushing: "dreamy"
});
const spriteCache = new Map();
function setCharacterImage(el, image) {
    el.dataset.sprite = image; // La ruta lógica se conserva incluso con el sustituto.
    const match = image.match(/^(.*\/Samael\/)([^/]+)\.png$/i);
    const fallback = match && samaelFallbacks[match[2]];
    if (!fallback) { el.src = image; return; }
    const substitute = match[1] + fallback + ".png";
    const cached = spriteCache.get(image);
    el.src = cached === true ? image : substitute;
    if (cached === true || cached === false || typeof Image === "undefined") return;
    let pending = cached;
    if (!pending) {
        pending = new Promise(resolve => {
            const probe = new Image();
            probe.onload = () => resolve(true);
            probe.onerror = () => resolve(false);
            probe.src = image;
        });
        spriteCache.set(image, pending);
    }
    pending.then(found => {
        spriteCache.set(image, found);
        if (found && activeCharacter === el && el.dataset.sprite === image) {
            el.src = image;
        }
    });
}

function animateCharacter(element, name, duration) {
    if (!element) return;
    clearTimeout(element.animationTimer);
    element.classList.remove("character-enter","character-bounce","character-turn");
    void element.offsetWidth;
    element.classList.add(name);
    element.animationTimer = setTimeout(() => element.classList.remove(name), duration);
}
function clearCharacter() {
    if (activeCharacter) clearTimeout(activeCharacter.animationTimer);
    characterLayer.replaceChildren();
    activeCharacter = null;
    activeCharacterPosition = "right";
}
function showCharacter(image, position = "right") {
    if (!activeCharacter) {
        clearCharacter();
        const el = document.createElement("img");
        el.id = "active-character";
        el.className = "character character-" + position;
        el.alt = "";
        setCharacterImage(el, image);
        characterLayer.appendChild(el);
        activeCharacter = el;
        activeCharacterPosition = position;
        animateCharacter(el,"character-enter",600);
    } else {
        if (activeCharacter.dataset.sprite !== image) changeCharacterSprite(image);
        if (activeCharacterPosition !== position) moveCharacter(position);
    }
}
function changeCharacterSprite(image) {
    if (!activeCharacter) return;
    setCharacterImage(activeCharacter, image);
    animateCharacter(activeCharacter,"character-bounce",400);
}
function moveCharacter(position) {
    if (!activeCharacter || position === activeCharacterPosition) return;
    activeCharacter.classList.remove("character-left","character-center","character-right");
    activeCharacter.classList.add("character-" + position);
    activeCharacterPosition = position;
    animateCharacter(activeCharacter,"character-turn",700);
}
function hideCharacter() {
    if (!activeCharacter) return;
    const el = activeCharacter;
    clearTimeout(el.animationTimer);
    el.classList.remove("character-enter","character-bounce","character-turn");
    el.classList.add("character-exit");
    activeCharacter = null;
    activeCharacterPosition = "right";
    setTimeout(() => el.remove(), 420);
}
