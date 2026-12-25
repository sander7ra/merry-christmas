// ==================================================
// Menú, guardado, opciones y salida
// ==================================================
const $ = id => document.getElementById(id);
const mainMenu=$("main-menu");
const newGameButton=$("new-game");
const continueButton=$("continue-game");
const loadButton=$("load-game");
const optionsButton=$("options");
const startScreen=$("start-screen");
const bgMusic=$("bg-music");
const optionsPanel=$("options-panel");
const loadPanel=$("load-panel");
const exitConfirmation=$("exit-confirmation");
const overwritePanel=$("overwrite-panel");
const overwriteConfirmation=$("overwrite-confirmation");
const musicVolume=$("music-volume");
const musicVolumeValue=$("music-volume-value");
const saveSlots=[1,2,3].map(i=>$("slot-"+i));
const overwriteSlots=[...document.querySelectorAll(".overwrite-slot")];
let selectedOverwriteSlot=null;
let exitAfterSaving=false;
let noticeTimer=null;

const hide=el=>el?.classList.add("hidden");
const show=el=>el?.classList.remove("hidden");
function isGameModalOpen() {
    return [exitConfirmation,overwritePanel,overwriteConfirmation,certificateViewer].some(el=>el&&!el.classList.contains("hidden"));
}
function notice(message) {
    const box=$("game-notice");
    box.textContent=message;
    show(box);
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>hide(box),2600);
}

// 1. Música y ajustes persistentes.
function setVolume(value) {
    bgMusic.volume=value;
    musicVolume.value=value;
    musicVolumeValue.textContent=Math.round(value*100)+"%";
    if(sceneMusic) sceneMusic.volume=value;
}
setVolume(getVolume());
startScreen.addEventListener("click",()=>{
    bgMusic.play().catch(()=>{});
    startScreen.classList.add("open");
},{once:true});
musicVolume.addEventListener("input",()=>{
    const volume=Number(musicVolume.value);
    setVolume(volume);
    try { localStorage.setItem("musicVolume",String(volume)); } catch {}
});
optionsButton.addEventListener("click",()=>show(optionsPanel));
$("close-options").addEventListener("click",()=>{
    hide(optionsPanel);
    $("exit-message").textContent="";
});
$("exit-game").addEventListener("click",()=>{
    window.close();
    setTimeout(()=>$("exit-message").textContent="Puedes cerrar esta pestaña desde tu navegador.",200);
});

// 2. Lectura y visualización de los tres slots.
function readSave(slotNumber) {
    try {
        const raw=localStorage.getItem("saveSlot"+slotNumber);
        if(!raw) return null;
        const data=JSON.parse(raw);
        if(!data || !Number.isInteger(Number(data.chapter)) || typeof data.scene!=="string") return null;
        return {...data,slot:slotNumber};
    } catch {return null;}
}
function getSavedGames() {return [1,2,3].map(readSave).filter(Boolean);}
function getLatestSave() {
    return getSavedGames().sort((a,b)=>(Number(b.timestamp)||0)-(Number(a.timestamp)||0))[0]||null;
}
function updateContinueButton() {continueButton.disabled=!getLatestSave();}
function formatSaveDate(timestamp) {
    const date=new Date(timestamp);
    if(!Number.isFinite(date.getTime())) return {date:"Fecha desconocida",time:""};
    return {date:date.toLocaleDateString("es-MX"),time:date.toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"})};
}
function appendSlotText(button,cls,text) {
    const el=document.createElement("span");
    el.className=cls;el.textContent=text;button.appendChild(el);
}
function renderSlot(button,i,overwrite=false) {
    if(!button) return;
    const save=readSave(i);
    button.replaceChildren();
    appendSlotText(button,"slot-title","Slot "+i);
    button.classList.toggle("empty-slot",!save);
    button.disabled=!save&&!overwrite;
    if(!save) return appendSlotText(button,"slot-info","Partida vacía");
    const date=formatSaveDate(save.timestamp);
    appendSlotText(button,"slot-info","Capítulo "+save.chapter+(save.title?" — "+save.title:""));
    appendSlotText(button,"slot-date",date.date);
    appendSlotText(button,"slot-time",date.time);
}
function updateLoadSlots(){saveSlots.forEach((b,i)=>renderSlot(b,i+1));}
function updateOverwriteSlots(){overwriteSlots.forEach(b=>renderSlot(b,Number(b.dataset.slot),true));}
function updateSaveUI(){updateContinueButton();updateLoadSlots();updateOverwriteSlots();}
loadButton.addEventListener("click",()=>{updateLoadSlots();show(loadPanel);});
$("close-load").addEventListener("click",()=>hide(loadPanel));

// 3. Nuevo juego y carga real, con el estado de ruta y los recursos visibles.
function stopMenuMusic(){bgMusic.pause();bgMusic.currentTime=0;}
function hideMenu(){mainMenu.style.display="none";hide(loadPanel);hide(optionsPanel);}
newGameButton.addEventListener("click",()=>{
    transitionScreen(async()=>{
        resetRouteVariables();
        currentEnding=null;
        stopMenuMusic();hideMenu();
        await loadChapter(1);
    });
});
async function loadGame(save) {
    if(!save || isTransitioning) return;
    return transitionScreen(async()=>{
        resetRouteVariables(save.variables);
        currentEnding=save.ending||null;
        const chapter=await getChapterData(save.chapter);
        const scene=chapter.scenes.find(x=>x.id===save.scene);
        if(!scene) throw new Error("No se encontró la escena guardada. Si es una partida de prueba antigua, empieza una nueva.");
        const byId=save.dialogueId?scene.dialogue.findIndex(d=>d.id===save.dialogueId):-1;
        const index=byId>=0?byId:Math.max(0,Math.min(Math.floor(Number(save.dialogueIndex)||0),scene.dialogue.length-1));
        currentChapter=chapter;
        stopMenuMusic();hideMenu();hide(endingScreen);
        startScene(scene,index,save.visual||null);
        hasUnsavedProgress=false;
        if(typing) finishTyping();
    });
}
continueButton.addEventListener("click",()=>{const save=getLatestSave();if(save)loadGame(save);});
saveSlots.forEach((button,i)=>button?.addEventListener("click",()=>{const save=readSave(i+1);if(save)loadGame(save);}));

// 4. Guardar toda la partida y aprobar sobrescrituras.
function createSaveData() {
    return {
        schema:2,
        chapter:currentChapter.chapter,
        title:currentChapter.title,
        scene:currentScene.id,
        dialogueIndex:dialogueIndex,
        dialogueId:currentDialogue[dialogueIndex]?.id||null,
        variables:structuredClone(routeVariables),
        visual:structuredClone(visualState),
        ending:currentEnding,
        timestamp:Date.now()
    };
}
function findEmptySlot(){
    for(let i=1;i<=3;i++)if(!readSave(i))return i;
    return null;
}
function saveGameToSlot(slotNumber){
    if(!currentScene || !currentChapter || isTransitioning || dialogueEnding) return false;
    try {
        localStorage.setItem("saveSlot"+slotNumber,JSON.stringify(createSaveData()));
        hasUnsavedProgress=false;
        updateSaveUI();
        notice("Partida guardada · Slot "+slotNumber);
        return true;
    } catch(error){
        notice("No se pudo guardar la partida.");
        console.error(error);
        return false;
    }
}
function requestSave(shouldExitAfterSave=false){
    stopSkip();
    if(isTransitioning || dialogueEnding) return;
    exitAfterSaving=shouldExitAfterSave;
    const empty=findEmptySlot();
    if(empty!==null){
        if(saveGameToSlot(empty)&&exitAfterSaving) returnToMenu();
        exitAfterSaving=false;
        return;
    }
    updateOverwriteSlots();show(overwritePanel);
}
$("game-save").addEventListener("click",()=>requestSave(false));
overwriteSlots.forEach(button=>button.addEventListener("click",()=>{
    selectedOverwriteSlot=Number(button.dataset.slot);
    $("overwrite-message").textContent="¿Seguro que quieres sobrescribir el Slot "+selectedOverwriteSlot+"?";
    hide(overwritePanel);show(overwriteConfirmation);
}));
$("confirm-overwrite").addEventListener("click",()=>{
    if(selectedOverwriteSlot===null) return;
    if(!saveGameToSlot(selectedOverwriteSlot)) return;
    hide(overwriteConfirmation);
    selectedOverwriteSlot=null;
    const leave=exitAfterSaving;
    exitAfterSaving=false;
    if(leave)returnToMenu();
});
$("cancel-overwrite-confirmation").addEventListener("click",()=>{
    hide(overwriteConfirmation);
    selectedOverwriteSlot=null;
    show(overwritePanel);
});
$("cancel-overwrite").addEventListener("click",()=>{
    hide(overwritePanel);exitAfterSaving=false;selectedOverwriteSlot=null;
});

// 5. Salir sin perder progreso accidentalmente.
function showMenuNow(){
    resetDialogueTimers();
    stopSceneMusic();
    clearCharacter();
    hideSceneOverlay();
    [gameScreen,chapterScreen,endingScreen,loadPanel,optionsPanel,exitConfirmation,overwritePanel,overwriteConfirmation].forEach(hide);
    mainMenu.style.display="flex";
    currentScene=null;
    currentChapter=null;
    exitAfterSaving=false;
    selectedOverwriteSlot=null;
    hasUnsavedProgress=false;
    updateSaveUI();
    bgMusic.play().catch(()=>{});
}
function returnToMenu(){stopSkip();return transitionScreen(showMenuNow);}
$("game-exit").addEventListener("click",()=>{
    if(isTransitioning||dialogueEnding)return;
    stopSkip();
    if(hasUnsavedProgress)show(exitConfirmation);
    else returnToMenu();
});
$("exit-without-saving").addEventListener("click",()=>{hide(exitConfirmation);returnToMenu();});
$("save-before-exit").addEventListener("click",()=>{hide(exitConfirmation);requestSave(true);});
$("cancel-exit")?.addEventListener("click",()=>hide(exitConfirmation));
$("ending-menu").addEventListener("click",returnToMenu);
updateSaveUI();
