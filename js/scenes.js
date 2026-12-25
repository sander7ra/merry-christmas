// Capítulos, escenas, transiciones y música del proyecto.
const gameScreen=document.getElementById("game-screen");
const sceneBackground=document.getElementById("scene-background");
const chapterScreen=document.getElementById("chapter-screen");
const chapterNumber=document.getElementById("chapter-number");
const chapterTitle=document.getElementById("chapter-title");
const transitionOverlay=document.getElementById("transition-overlay");
const endingScreen=document.getElementById("ending-screen");
let currentChapter=null;
let currentScene=null;
let sceneMusic=null;
let sceneMusicKey=null;
// Pistas opcionales locales. El nombre corresponde al número de capítulo mostrado.
const chapterMusicFiles=Object.freeze({
    2:{path:"audio/music/cap2.mp3",start:0},
    3:{path:"audio/music/cap3.mp3",start:0},
    4:{path:"audio/music/cap4.mp3",start:0},
    5:{path:"audio/music/cap5.mp3",start:0},
    6:{path:"audio/music/cap6.mp3",start:4208},
    7:{path:"audio/music/cap7.mp3",start:0}
});
const unavailableChapterTracks=new Set();
let isTransitioning=false;
let currentEnding=null;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function fetchChapter(number) {
    const response=await fetch("data/chapters/chapter"+number+".json");
    if (!response.ok) throw new Error("No se pudo abrir el capítulo "+number);
    const chapter=await response.json();
    if (!Array.isArray(chapter.scenes) || !chapter.scenes.length) throw new Error("Capítulo sin escenas");
    return chapter;
}
async function getChapterData(number) {
    number=Number(number);
    if (number<2 || number>4) return fetchChapter(number);
    const first=routeVariables.firstTask;
    const order=[first,...["cake","tree","gift"].filter(t=>t!==first)];
    const file={cake:2,tree:3,gift:4}[order[number-2]];
    const data=await fetchChapter(file);
    // El capítulo que contiene los regalos también conserva el interludio.
    // Solo se agrega al terminar los tres preparativos, sin importar su orden.
    const scenes=data.scenes.filter(s=>!s.finalPreparations);
    if (number===4) {
        const giftData=file===4?data:await fetchChapter(4);
        scenes.push(...giftData.scenes.filter(s=>s.finalPreparations));
    }
    return {...data,chapter:number,sourceChapter:file,scenes};
}
async function loadChapter(number) {
    const data=await getChapterData(number);
    currentChapter=data;
    currentScene=null;
    resetDialogueTimers();
    clearCharacter();
    hideSceneOverlay();
    gameScreen.classList.add("hidden");
    showChapterIntro(data);
}
function showChapterIntro(chapter) {
    chapterNumber.textContent="Capítulo "+chapter.chapter;
    chapterTitle.textContent=chapter.title;
    chapterScreen.classList.remove("hidden");
}
chapterScreen.addEventListener("click",()=>{
    if (isTransitioning || !currentChapter) return;
    startScene(currentChapter.scenes[0]);
    chapterScreen.classList.add("hidden");
});
function setSceneBackground(primary, fallback=null) {
    const paths=[primary,fallback].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i);
    sceneBackground.style.backgroundImage=paths.map(path=>"url("+JSON.stringify(path)+")").join(", ") || "none";
}
function startScene(scene,index=0,snapshot=null) {
    currentScene=scene;
    chapterScreen.classList.add("hidden");
    gameScreen.classList.remove("hidden");
    setSceneBackground(scene.background,scene.backgroundFallback);
    playSceneMusic(scene.music);
    startDialogue(scene.dialogue,index,snapshot);
}
function getVolume() {
    try {
        const raw=localStorage.getItem("musicVolume");
        const value=raw==null?0.5:Number(raw);
        return Number.isFinite(value)?Math.max(0,Math.min(1,value)):0.5;
    } catch { return 0.5; }
}
function stopSceneMusic() {
    if (sceneMusic) sceneMusic.pause();
    sceneMusic=null;
    sceneMusicKey=null;
}
function playAudioFile(path, preferred=null) {
    if (!path) return; // El silencio es válido.
    const track=new Audio(path);
    sceneMusic=track;
    sceneMusicKey=path;
    track.loop=true;
    track.volume=getVolume();
    let loopFrom=0;
    let failed=false;
    const onFailure=()=>{
        if (failed || sceneMusic!==track) return;
        failed=true;
        if (!preferred) { stopSceneMusic(); return; }
        unavailableChapterTracks.add(path);
        // Si el archivo opcional no existe, usa la pista original de la escena activa.
        const fallback=currentScene?.music;
        stopSceneMusic();
        if (fallback && fallback!==path) playAudioFile(fallback);
    };
    track.addEventListener("error",onFailure,{once:true});
    track.addEventListener("loadedmetadata",()=>{
        if (sceneMusic!==track) return;
        // Cap. 6: un archivo completo puede empezar en 1:10:08; si ya es un
        // fragmento corto, se reproduce desde su inicio.
        const requested=preferred?.start || 0;
        if (requested>0 && Number.isFinite(track.duration) && track.duration>requested+1) {
            loopFrom=requested;
            try { track.currentTime=loopFrom; track.loop=false; } catch { loopFrom=0; track.loop=true; }
        }
    },{once:true});
    track.addEventListener("ended",()=>{
        if (sceneMusic!==track || !loopFrom) return;
        track.currentTime=loopFrom;
        track.play().catch(()=>{});
    });
    track.play().catch(error=>{
        if (error?.name==="NotSupportedError") onFailure();
    });
}
function playSceneMusic(fallback) {
    const config=chapterMusicFiles[currentChapter?.chapter];
    if (config && !unavailableChapterTracks.has(config.path)) {
        // Si la pista está activa, no reiniciarla al ir a otra escena del mismo capítulo.
        if (sceneMusic && sceneMusicKey===config.path) return;
        stopSceneMusic();
        playAudioFile(config.path,config);
    } else {
        stopSceneMusic();
        playAudioFile(fallback);
    }
}
async function fadeSceneMusic(duration=1000) {
    const track=sceneMusic;
    if (!track) return;
    const start=track.volume;
    for(let i=1;i<=10;i++) { await wait(duration/10); track.volume=Math.max(0,start*(1-i/10)); }
    if (sceneMusic===track) stopSceneMusic();
    else track.pause();
}
async function transitionScreen(callback) {
    if (isTransitioning) return;
    isTransitioning=true;
    stopSkip();
    transitionOverlay.classList.add("active");
    try {
        await wait(700);
        await callback();
        await wait(180);
    } catch(error) {
        console.error(error);
        alert("No se pudo abrir esta parte del juego. "+error.message);
        showMenuNow();
    } finally {
        transitionOverlay.classList.remove("active");
        isTransitioning=false;
    }
}
async function endCurrentScene(data) {
    if (isTransitioning || !currentScene) return;
    const finished=currentScene;
    if(finished.taskComplete && !routeVariables.completedTasks.includes(finished.taskComplete)) routeVariables.completedTasks.push(finished.taskComplete);
    hideCharacter();
    hideSceneOverlay();
    await transitionScreen(async()=>{
        const index=currentChapter.scenes.findIndex(x=>x.id===finished.id);
        if(index<0) throw new Error("Escena actual no encontrada");
        const next=currentChapter.scenes[index+1];
        const preferred=chapterMusicFiles[currentChapter.chapter];
        const keepChapterMusic=Boolean(next && preferred && sceneMusic && sceneMusicKey===preferred.path);
        if(data.musicFadeOut && !keepChapterMusic) await fadeSceneMusic(700);
        if(next) startScene(next);
        else if(currentChapter.chapter<7) { stopSceneMusic(); await loadChapter(currentChapter.chapter+1); }
        else {
            stopSceneMusic();
            resetDialogueTimers();
            gameScreen.classList.add("hidden");
            document.getElementById("ending-title").textContent=({
                good:"Hasta dentro de diecisiete años",
                neutral:"Una Navidad que recordar",
                sad:"Quizá en otra Navidad"
            })[currentEnding] || "Feliz Navidad";
            endingScreen.classList.remove("hidden");
            hasUnsavedProgress=false;
        }
    });
}
function recordEnding(id) {
    currentEnding=id;
    try {
        const list=JSON.parse(localStorage.getItem("unlockedEndings")||"[]");
        if (!list.includes(id)) localStorage.setItem("unlockedEndings",JSON.stringify([...list,id]));
    } catch {}
}
