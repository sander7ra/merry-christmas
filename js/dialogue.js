// ==================================================
// Motor de diálogo, elecciones, objetos y Skip
// ==================================================
const dialogueBox = document.getElementById("dialogue-box");
const dialogueText = document.getElementById("dialogue-text");
const speakerName = document.getElementById("speaker-name");
const dialogueNext = document.getElementById("dialogue-next");
const choiceContainer = document.getElementById("choice-container");
const sceneOverlayLayer = document.getElementById("scene-overlay-layer");
const skipButton = document.getElementById("game-skip");
const certificateViewer = document.getElementById("certificate-viewer");
const certificateFullImage = document.getElementById("certificate-full-image");
const closeCertificateButton = document.getElementById("close-certificate");
const certificatePath = "assets/icons/MyLotus.webp";
let certificateTrigger = null;

let currentDialogue = [];
let dialogueIndex = 0;
let typing = false;
let typingTimer = null;
let fullText = "";
let textSpeed = 35;
let hasUnsavedProgress = false;
let skipping = false;
let skipTimer = null;
let endTimer = null;
let dialogueEnding = false;
let choicesPending = false;
let visualState = {};

// 1. Inicio / limpieza.
function resetDialogueTimers() {
    clearInterval(typingTimer);
    clearTimeout(endTimer);
    typingTimer = endTimer = null;
    typing = false;
    dialogueEnding = false;
    choicesPending = false;
    stopSkip();
    hideChoices();
}
function hideChoices() {
    choiceContainer.classList.add("hidden");
    choiceContainer.replaceChildren();
}
function startDialogue(dialogues, index = 0, snapshot = null) {
    resetDialogueTimers();
    currentDialogue = dialogues;
    dialogueIndex = Math.max(0, Math.min(index, dialogues.length - 1));
    visualState = {
        background: currentScene.background ?? null,
        backgroundFallback: currentScene.backgroundFallback ?? "assets/backgrounds/bedroom.jpg",
        character: null, overlayImage: null, overlayFallback: null, starGlow: false,
        speaker: "", text: ""
    };
    clearCharacter();
    hideSceneOverlay();
    // Restablecer los recursos visibles guardados, sin repetir elecciones.
    if (snapshot) {
        Object.assign(visualState, snapshot);
    } else if (dialogueIndex > 0) {
        // Compatibilidad con partidas antiguas sin estado visual.
        // Reconstruye una ruta posible, sin sumar puntos.
        const queue = [[0, []]], visited = new Set();
        while (queue.length) {
            const [i,path] = queue.shift();
            if (i < 0 || i >= dialogues.length || visited.has(i)) continue;
            visited.add(i);
            if (i === dialogueIndex) {
                path.forEach(j => rememberVisual(dialogues[j]));
                break;
            }
            const d = dialogues[i];
            const targets = d.choices ? d.choices.map(c => c.next) :
                d.branch ? d.branch.map(c => c.next) : d.next ? [d.next] : null;
            for (const target of targets || [null]) {
                const j = target ? dialogues.findIndex(x => x.id === target) : i + 1;
                queue.push([j,[...path,i]]);
            }
        }
    }
    renderVisualState();
    hasUnsavedProgress = true;
    showDialogue();
}
function rememberVisual(d) {
    if (Object.hasOwn(d,"background")) {
        visualState.background = d.background;
        visualState.starGlow = false;
        visualState.backgroundFallback = Object.hasOwn(d,"backgroundFallback") ? d.backgroundFallback : currentScene.backgroundFallback ?? "assets/backgrounds/bedroom.jpg";
    }
    if (Object.hasOwn(d,"starGlow")) visualState.starGlow = Boolean(d.starGlow);
    if (d.character?.hide) visualState.character = null;
    else if (d.character?.sprite) visualState.character = {
        sprite:d.character.sprite, position:d.character.position || visualState.character?.position || "right"
    };
    else if (d.character?.position && visualState.character) visualState.character.position = d.character.position;
    if (d.hideOverlay) { visualState.overlayImage = null; visualState.overlayFallback = null; }
    if (d.overlayImage) { visualState.overlayImage=d.overlayImage; visualState.overlayFallback=d.overlayFallback || null; }
    if (!(d.choices?.length && !d.text)) {
        visualState.speaker=d.speaker || "";
        visualState.text=getDialogueText(d);
    }
}
function getDialogueText(d) {
    if (!d.textBy) return d.text || "";
    return d.textBy.cases?.[routeVariables[d.textBy.variable]] ?? d.textBy.default ?? d.text ?? "";
}
function renderVisualState() {
    setSceneBackground(visualState.background,visualState.backgroundFallback);
    renderStarGlow();
    if (visualState.character) showCharacter(visualState.character.sprite,visualState.character.position);
    else clearCharacter();
    if (visualState.overlayImage) showSceneOverlay(visualState.overlayImage,visualState.overlayFallback);
    else hideSceneOverlay();
}
function handleDialogueCharacter(data) {
    if (!data) return;
    if (data.hide) { hideCharacter(); return; }
    const image = data.sprite || activeCharacter?.dataset.sprite;
    if (!image) return;
    showCharacter(image,data.position || activeCharacterPosition || "right");
}

function renderStarGlow() {
    sceneBackground.classList.toggle("star-glow", Boolean(visualState.starGlow) && visualState.background === "assets/backgrounds/cielonoche.jpg");
}

// 2. Presentación de diálogos.
function showDialogue() {
    clearInterval(typingTimer);
    clearTimeout(endTimer);
    typing = false;
    dialogueEnding = false;
    choicesPending = false;
    hideChoices();
    dialogueNext.classList.remove("visible");
    // Resuelve saltos automáticos sin pantallas vacías ni recursión infinita.
    for (let guard=0; guard<100; guard++) {
        const d = currentDialogue[dialogueIndex];
        if (!d) {
            stopSkip();
            dialogueEnding=true;
            endCurrentScene({musicFadeOut:true,fadeToBlack:true});
            return;
        }
        if (d.branch) {
            const score=routeVariables.samaelHappiness;
            const branch=d.branch.find(b => (b.min == null || score>=b.min) && (b.max == null || score<=b.max));
            const index=currentDialogue.findIndex(x=>x.id===branch?.next);
            if (index<0) return dialogueError("No existe una ruta para este final.");
            dialogueIndex=index;
            continue;
        }
        if (d.set) Object.assign(routeVariables,d.set);
        rememberVisual(d);
        if (Object.hasOwn(d,"background")) setSceneBackground(visualState.background,visualState.backgroundFallback);
        renderStarGlow();
        if (d.pauseSkip) stopSkip();
        if (d.hideOverlay) hideSceneOverlay();
        if (d.overlayImage) showSceneOverlay(d.overlayImage,d.overlayFallback);
        handleDialogueCharacter(d.character);
        if (d.ending) recordEnding(d.ending);
        if (d.auto) {
            const next=d.next ? currentDialogue.findIndex(x=>x.id===d.next) : dialogueIndex+1;
            if (next<0) return dialogueError("Falta el diálogo " + d.next);
            dialogueIndex=next;
            continue;
        }
        speakerName.textContent=visualState.speaker;
        choicesPending=Boolean(d.choices?.length);
        // Mantén el diálogo anterior bajo las opciones si la entrada de decisión no tiene texto.
        typeText(visualState.text, choicesPending && !d.text);
        return;
    }
    dialogueError("Se detectó un ciclo de saltos automáticos.");
}
function dialogueError(message) {
    stopSkip();
    dialogueEnding=true;
    speakerName.textContent="";
    dialogueText.textContent=message;
    console.error(message);
}
function typeText(text, instant=false) {
    clearInterval(typingTimer);
    fullText=text || "";
    dialogueText.textContent="";
    dialogueNext.classList.remove("visible");
    typing=true;
    if (instant || skipping || !fullText || textSpeed<=0) { finishTyping(); return; }
    let i=0;
    typingTimer=setInterval(()=>{
        dialogueText.textContent=fullText.slice(0,++i);
        if (i>=fullText.length) finishTyping();
    },textSpeed);
}
function finishTyping() {
    if (!typing) return;
    clearInterval(typingTimer);
    typing=false;
    dialogueText.textContent=fullText;
    const d=currentDialogue[dialogueIndex];
    if (!d) return;
    if (d.endScene) {
        stopSkip();
        dialogueEnding=true;
        endTimer=setTimeout(()=>endCurrentScene(d),500);
        return;
    }
    if (d.choices?.length) {
        showChoices(d.choices);
        return;
    }
    dialogueNext.classList.add("visible");
}

// 3. Decisiones, navegación y avance.
function showChoices(choices) {
    stopSkip();
    choicesPending=true;
    hideChoices();
    dialogueNext.classList.remove("visible");
    choiceContainer.classList.remove("hidden");
    for (const choice of choices) {
        const button=document.createElement("button");
        button.type="button";
        button.className="choice-button";
        button.textContent=choice.text;
        button.addEventListener("click",()=>{
            if (!choicesPending || dialogueEnding || isGameModalOpen()) return;
            const index=choice.next ? currentDialogue.findIndex(x=>x.id===choice.next) : dialogueIndex+1;
            if (index<0) return dialogueError("Falta el diálogo " + choice.next);
            choicesPending=false;
            hideChoices();
            applyChoice(choice);
            hasUnsavedProgress=true;
            dialogueIndex=index;
            showDialogue();
        });
        choiceContainer.appendChild(button);
    }
    positionChoices();
}
function goToDialogueId(id) {
    const i=currentDialogue.findIndex(d=>d.id===id);
    if (i<0) return dialogueError("No existe el diálogo " + id);
    dialogueIndex=i;
    hasUnsavedProgress=true;
    showDialogue();
}
function advanceDialogue() {
    if (dialogueEnding || choicesPending || isGameModalOpen() || isTransitioning) return;
    const d=currentDialogue[dialogueIndex];
    if (!d) return;
    if (d.next) { goToDialogueId(d.next); return; }
    dialogueIndex++;
    hasUnsavedProgress=true;
    showDialogue();
}
function positionChoices() {
    choiceContainer.style.bottom=(dialogueBox.offsetHeight+16)+"px";
}
if (typeof ResizeObserver !== "undefined") new ResizeObserver(positionChoices).observe(dialogueBox);
window.addEventListener("resize",positionChoices);

// 4. Objetos / CG: si falta el PNG, se conserva el diálogo y se usa la alternativa.
function showSceneOverlay(image, fallback=null) {
    if (!sceneOverlayLayer) return;
    hideSceneOverlay();
    const img=document.createElement("img");
    const isCertificate = image === certificatePath;
    img.alt=isCertificate ? "Certificado estelar My White Lily" : "";
    img.className="scene-overlay-image";
    img.onerror=()=>{
        if (fallback && img.getAttribute("src")!==fallback) img.src=fallback;
        else img.remove();
    };
    img.src=image;
    if (isCertificate) {
        const button=document.createElement("button");
        button.type="button";
        button.className="certificate-preview";
        const label=document.createElement("span");
        label.textContent="Ver certificado en grande";
        button.appendChild(img);
        button.appendChild(label);
        button.addEventListener("click",()=>openCertificateViewer(button));
        sceneOverlayLayer.appendChild(button);
    } else sceneOverlayLayer.appendChild(img);
}
function openCertificateViewer(trigger=null) {
    if (!certificateViewer || !certificateFullImage) return;
    stopSkip();
    certificateTrigger=trigger;
    certificateFullImage.src=certificatePath;
    certificateViewer.classList.remove("hidden");
    closeCertificateButton?.focus?.();
}
function closeCertificateViewer(restoreFocus=true) {
    certificateViewer?.classList.add("hidden");
    if (restoreFocus) certificateTrigger?.focus?.();
    certificateTrigger=null;
}
function hideSceneOverlay() {
    closeCertificateViewer(false);
    sceneOverlayLayer?.replaceChildren();
}
closeCertificateButton?.addEventListener("click",()=>closeCertificateViewer());
document.getElementById("ending-certificate")?.addEventListener("click",()=>openCertificateViewer(document.getElementById("ending-certificate")));
window.addEventListener("keydown",event=>{
    if (event.key==="Escape" && certificateViewer && !certificateViewer.classList.contains("hidden")) closeCertificateViewer();
});

// 5. Skip: nunca selecciona por el jugador.
function stopSkip() {
    skipping=false;
    clearTimeout(skipTimer);
    skipTimer=null;
    if (skipButton) skipButton.textContent="Saltar";
}
function startSkip() {
    if (skipping) { stopSkip(); return; }
    if (dialogueEnding || isTransitioning || isGameModalOpen()) return;
    if (choicesPending) { if (typing) finishTyping(); return; }
    skipping=true;
    skipButton.textContent="Detener";
    skipNextDialogue();
}
function skipNextDialogue() {
    if (!skipping || dialogueEnding || choicesPending || isGameModalOpen() || isTransitioning) { stopSkip(); return; }
    if (typing) finishTyping();
    if (!skipping || dialogueEnding || choicesPending) { stopSkip(); return; }
    skipTimer=setTimeout(()=>{
        if (!skipping) return;
        advanceDialogue();
        skipNextDialogue();
    },100);
}
dialogueBox.addEventListener("click",()=>{
    if (isTransitioning || isGameModalOpen() || dialogueEnding) return;
    if (skipping) { stopSkip(); return; }
    if (typing) { finishTyping(); return; }
    if (choicesPending) return;
    advanceDialogue();
});
skipButton?.addEventListener("click",startSkip);
