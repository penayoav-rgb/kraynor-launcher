let songs = [];
let currentSongIndex = 0;
let musicLibraryTracks = [];
let savedYouTubeTracks = [];
let musicPlaylists = [];
let musicFavoriteIds = new Set();
let activeMusicType = "local";
let socialUser = null;
let selectedSocialFriend = null;
let socialPresenceTimer = null;
let socialRefreshTimer = null;
let socialChatTimer = null;
let socialFriendData = null;
let socialFriendFavorites = new Set();
let socialFriendNotes = {};
let suggestionItems = [];
let savedInstances = [];
let pendingUpdate = null;
let updateCheckTimer = null;
let updateCheckInProgress = false;
let updateInProgress = false;
let savedSkinDataUrl = "";
let savedSkinPreviewUrl = "";
let hideTutorialAtStart = false;
let tutorialStepIndex = 0;
let setupComplete = false;
let detectedLocalServerIp = "";
let detectedPublicServerIp = "";

const kraynorTranslations = {
    es: {
        setupSubtitle: "Prepara tu experiencia antes del primer lanzamiento.",
        setupLanguage: "Idioma",
        setupProfile: "Tipo de instalación",
        setupPath: "Carpeta de instalación",
        setupOpenFolder: "Abrir carpeta",
        setupInstall: "Instalar KRAYNOR",
        setupMinecraft: "Minecraft y Java",
        setupMods: "Mods y Modrinth",
        setupMusic: "Biblioteca musical",
        setupServers: "Servidores locales",
        setupProfiles: "Perfiles e instancias",
        nav: { servidores: "Servidores", inicio: "Inicio", instancias: "Instancias", modrinth: "Modrinth", biblioteca: "Biblioteca", skins: "Skins y aspecto", amigos: "Amigos", sugerencias: "Sugerencias", administracion: "Administración", musica: "Biblioteca musical" },
        play: "JUGAR AHORA",
        tutorial: "Tutorial",
        login: "Iniciar sesión",
        explore: "Explorar todos",
    },
    en: {
        setupSubtitle: "Prepare your experience before the first launch.",
        setupLanguage: "Language",
        setupProfile: "Installation type",
        setupPath: "Installation folder",
        setupOpenFolder: "Open folder",
        setupInstall: "Install KRAYNOR",
        setupMinecraft: "Minecraft and Java",
        setupMods: "Mods and Modrinth",
        setupMusic: "Music library",
        setupServers: "Local servers",
        setupProfiles: "Profiles and instances",
        nav: { servidores: "Servers", inicio: "Home", instancias: "Instances", modrinth: "Modrinth", biblioteca: "Library", skins: "Skins & Appearance", amigos: "Friends", sugerencias: "Suggestions", administracion: "Administration", musica: "Music Library" },
        play: "PLAY NOW",
        tutorial: "Tutorial",
        login: "Sign in",
        explore: "Explore all",
    },
    pt: {
        setupSubtitle: "Prepare sua experiência antes da primeira execução.",
        setupLanguage: "Idioma",
        setupProfile: "Tipo de instalação",
        setupPath: "Pasta de instalação",
        setupOpenFolder: "Abrir pasta",
        setupInstall: "Instalar KRAYNOR",
        setupMinecraft: "Minecraft e Java",
        setupMods: "Mods e Modrinth",
        setupMusic: "Biblioteca musical",
        setupServers: "Servidores locais",
        setupProfiles: "Perfis e instâncias",
        nav: { servidores: "Servidores", inicio: "Início", instancias: "Instâncias", modrinth: "Modrinth", biblioteca: "Biblioteca", skins: "Skins e aparência", amigos: "Amigos", sugerencias: "Sugestões", administracion: "Administração", musica: "Biblioteca musical" },
        play: "JOGAR AGORA",
        tutorial: "Tutorial",
        login: "Entrar",
        explore: "Explorar tudo",
    },
};

const tutorialSteps = [
    {
        tab: "inicio",
        selector: ".nav-scroll",
        title: "Navegar entre pestañas",
        description: "Pulsa una pestaña para abrirla. Para desplazarte por la lista o el contenido, usa la rueda del ratón o haz clic en el área y pulsa ↑/↓. Las flechas ←/→ sirven si hay contenido horizontal. En campos de texto y menús, las flechas controlan el cursor o la opción.",
    },
    {
        tab: "inicio",
        selector: ".version-controls",
        title: "Inicio: versión y memoria",
        description: "Selecciona la versión de Minecraft y ajusta la memoria RAM antes de jugar. Tus selecciones se guardan en la configuración.",
    },
    {
        tab: "inicio",
        selector: "#play-btn",
        title: "JUGAR AHORA",
        description: "Descarga lo necesario y lanza Minecraft con la versión y RAM elegidas. El estado y el porcentaje aparecen debajo del botón.",
    },
    {
        tab: "inicio",
        selector: ".right-panel .panel-card:first-child",
        title: "Entrar a un servidor destacado",
        description: "Cada botón Entrar inicia Minecraft y se conecta a la dirección que aparece junto al nombre del servidor.",
    },
    {
        tab: "inicio",
        selector: ".modrinth-section .secondary-btn",
        title: "Explorar todo Modrinth",
        description: "Abre la pestaña Modrinth para buscar mods, modpacks o shaders.",
    },
    {
        tab: "inicio",
        selector: ".right-panel .panel-card:last-child .secondary-btn",
        title: "Cambiar skin desde Inicio",
        description: "Abre el gestor de skins para subir un PNG o buscar la skin de otro jugador.",
    },
    {
        tab: "inicio",
        selector: "#home-mods-grid .mod-card .install-btn",
        fallbackSelector: ".modrinth-section",
        title: "Mods destacados",
        description: "Si hay tarjetas disponibles, Instalar con 1 Click agrega ese mod. Si no hay resultados cargados, usa Explorar todos para buscarlos en Modrinth.",
    },
    {
        tab: "inicio",
        selector: ".account-box",
        title: "Cuenta: modo y nickname",
        description: "Elige el modo de cuenta y escribe el nickname que usarás en el launcher. En modo Premium se requiere la sesión correspondiente.",
    },
    {
        tab: "inicio",
        selector: "#login-btn",
        title: "Guardar la sesión",
        description: "Pulsa Iniciar sesión para guardar tu perfil. Si ya hay una sesión guardada, este botón permite actualizarla.",
    },
    {
        tab: "servidores",
        selector: "#new-srv-name",
        title: "Servidor: nombre",
        description: "Escribe el nombre de la carpeta y del servidor local. Si lo dejas vacío, se usará el nombre predeterminado.",
    },
    {
        tab: "servidores",
        selector: "#new-srv-ram",
        title: "Servidor: memoria RAM",
        description: "Indica cuánta memoria asignará el archivo de inicio al servidor.",
    },
    {
        tab: "servidores",
        selector: "#new-srv-version",
        title: "Servidor: versión de Minecraft",
        description: "Elige la versión del servidor. La disponibilidad de Paper, Forge y otras distribuciones depende de cada versión.",
    },
    {
        tab: "servidores",
        selector: "#new-srv-type",
        title: "Servidor: distribución",
        description: "El launcher instala Vanilla, Paper, Purpur, Fabric, Forge, NeoForge o compila Spigot automáticamente. Si no hay una versión compatible, mostrará un error claro.",
    },
    {
        tab: "servidores",
        selector: "#server-preset",
        title: "Plantillas rápidas de servidor",
        description: "Elige un punto de partida para Supervivencia, Creativo, exploración pacífica o PvP. Puedes cambiar cualquier valor de la plantilla antes de crear el servidor.",
    },
    {
        tab: "servidores",
        selector: ".server-advanced-options summary",
        title: "Opciones avanzadas del mundo",
        description: "Abre este panel para elegir modo de juego, dificultad, máximo de jugadores, PvP, Nether, vuelo, protección de aparición, descripción y distancias de chunks. Una distancia alta puede requerir más memoria.",
    },
    {
        tab: "servidores",
        selector: "#new-srv-port",
        title: "Servidor: puerto",
        description: "El puerto predeterminado es 25565. Para conectarte desde Internet tendrás que reenviar este puerto TCP en tu router.",
    },
    {
        tab: "servidores",
        selector: "#new-srv-online",
        title: "Servidor: autenticación",
        description: "Activa Premium para exigir cuentas autenticadas. El modo No-Premium permite entrar sin autenticación oficial.",
    },
    {
        tab: "servidores",
        selector: "#new-srv-access",
        title: "Servidor: conexión y dominio",
        description: "Elige LAN, una IP/dominio público o DuckDNS. Al elegir una opción externa aparecerá el campo correspondiente. Para conexiones desde Internet también necesitas configurar el router y el firewall.",
    },
    {
        tab: "servidores",
        selector: "#new-srv-public-address",
        fallbackSelector: "#new-srv-access",
        title: "Servidor: IP pública o dominio",
        description: "Este campo aparece al elegir IP pública o dominio. Escribe la dirección sin el puerto; el launcher añade el puerto seleccionado.",
    },
    {
        tab: "servidores",
        selector: "#new-srv-duckdns-domain",
        fallbackSelector: "#new-srv-access",
        title: "Servidor: subdominio DuckDNS",
        description: "Al elegir DuckDNS, escribe solo el subdominio que registraste en DuckDNS. El launcher añade .duckdns.org.",
    },
    {
        tab: "servidores",
        selector: "#update-duckdns-btn",
        fallbackSelector: "#new-srv-access",
        title: "Actualizar DuckDNS",
        description: "Después de elegir DuckDNS y completar el token, pulsa este botón para asociar el dominio a tu IP pública. El token se borra al terminar.",
    },
    {
        tab: "servidores",
        selector: "#detect-local-ip-btn",
        title: "Detectar IP local",
        description: "Detecta la dirección local de tu equipo. Solo sirve para compartir el servidor con personas conectadas a la misma red.",
    },
    {
        tab: "servidores",
        selector: "#show-public-ip-btn",
        title: "Consultar IP pública",
        description: "Consulta la IP que ve Internet. Solo se solicita cuando pulsas este botón y no se guarda; compartirla no garantiza acceso si tu router usa CGNAT.",
    },
    {
        tab: "servidores",
        selector: "#copy-local-server-address-btn",
        title: "Copiar dirección local",
        description: "Copia la IP local y el puerto seleccionado para compartirlos con alguien en tu misma red. Al cambiar el puerto, la dirección se actualiza.",
    },
    {
        tab: "servidores",
        selector: "#copy-created-server-address-btn",
        fallbackSelector: "#create-local-server-btn",
        title: "Copiar dirección del servidor",
        description: "Después de crear un servidor, aquí aparece la dirección completa (incluido el puerto) para copiarla y compartirla.",
    },
    {
        tab: "servidores",
        selector: "#create-local-server-btn",
        title: "Crear Servidor",
        description: "Descarga o instala la distribución elegida, prepara EULA, server.properties y los archivos para iniciar. Spigot puede tardar porque se compila.",
    },
    {
        tab: "servidores",
        selector: "#refresh-local-servers-btn",
        title: "Actualizar lista de servidores",
        description: "Vuelve a leer las carpetas locales y muestra cuáles tienen archivos de inicio listos.",
    },
    {
        tab: "servidores",
        selector: "#local-servers-list .srv-row-actions .mini-play-btn",
        fallbackSelector: "#create-local-server-btn",
        title: "Iniciar un servidor",
        description: "Iniciar ejecuta el script adecuado para la distribución. Si no ves filas todavía, crea un servidor primero.",
    },
    {
        tab: "servidores",
        selector: "#local-servers-list .srv-row-actions .secondary-btn",
        fallbackSelector: "#create-local-server-btn",
        title: "Abrir la carpeta del servidor",
        description: "El botón Carpeta de cada fila abre esa carpeta en el Explorador de archivos.",
    },
    {
        tab: "servidores",
        selector: "#local-servers-list .srv-row-actions .copy-server-address-btn",
        fallbackSelector: "#create-local-server-btn",
        title: "Copiar IP de un servidor guardado",
        description: "Cada servidor guardado muestra su dirección local y tiene un botón para copiarla. Solo funcionará para personas de tu misma red.",
    },
    {
        tab: "servidores",
        selector: "#ping-host-input",
        title: "Comprobar un servidor: host",
        description: "Escribe una IP o dominio para comprobar si un servidor responde.",
    },
    {
        tab: "servidores",
        selector: "#ping-port-input",
        title: "Comprobar un servidor: puerto",
        description: "Indica el puerto que quieres probar; normalmente Minecraft usa 25565.",
    },
    {
        tab: "servidores",
        selector: "#tab-servidores .servers-layout .panel-card:nth-child(2) .secondary-btn",
        title: "Probar IP",
        description: "Comprueba únicamente el host y puerto escritos y muestra si responde y el tiempo de ping.",
    },
    {
        tab: "servidores",
        selector: "#tab-servidores .servers-layout .panel-card:nth-child(2) button:disabled",
        title: "Escaneo de red",
        description: "El escaneo automático de toda la red permanece deshabilitado. Para comprobar un servidor, usa Probar IP con su dirección concreta.",
    },
    {
        tab: "instancias",
        selector: "#inst-name",
        title: "Instancia: nombre",
        description: "Pon un nombre que te ayude a reconocer el perfil que estás guardando.",
    },
    {
        tab: "instancias",
        selector: "#inst-version",
        title: "Instancia: versión",
        description: "Elige la versión de Minecraft que quedará asociada a este perfil.",
    },
    {
        tab: "instancias",
        selector: "#inst-ram",
        title: "Instancia: memoria RAM",
        description: "Define la memoria que se aplicará cuando cargues este perfil.",
    },
    {
        tab: "instancias",
        selector: "#tab-instancias .form-row .install-btn",
        title: "Crear Instancia",
        description: "Guarda el nombre, versión y RAM como un perfil. No inicia el juego todavía.",
    },
    {
        tab: "instancias",
        selector: "#instance-search",
        title: "Buscar perfiles",
        description: "Filtra tus perfiles por nombre o versión; el filtro se aplica mientras escribes.",
    },
    {
        tab: "instancias",
        selector: "#instance-loader-filter",
        title: "Filtrar por cargador",
        description: "Muestra solo perfiles Vanilla, Fabric, Forge, NeoForge o Quilt.",
    },
    {
        tab: "instancias",
        selector: "#instance-sort",
        title: "Ordenar perfiles",
        description: "Ordena por los perfiles más recientes, por nombre o por versión.",
    },
    {
        tab: "instancias",
        selector: "#instances-list .list-item .install-btn",
        fallbackSelector: "#tab-instancias .form-row .install-btn",
        title: "Cargar un perfil",
        description: "Cada perfil guardado ofrece Cargar en Inicio para aplicar su versión y memoria. Crea una instancia si aún no aparece ninguna.",
    },
    {
        tab: "modrinth",
        selector: "#modrinth-type",
        title: "Modrinth: tipo de contenido",
        description: "Escoge si quieres buscar mods, modpacks o shaders.",
    },
    {
        tab: "modrinth",
        selector: "#mod-search",
        title: "Modrinth: buscar",
        description: "Escribe el nombre o parte del nombre y pulsa Enter para consultar resultados.",
    },
    {
        tab: "modrinth",
        selector: "#mods-grid .mod-card .install-btn",
        fallbackSelector: "#mod-search",
        title: "Instalar desde un resultado",
        description: "Cada tarjeta de resultado tiene Instalar con 1 Click. El botón descarga e instala el proyecto seleccionado.",
    },
    {
        tab: "biblioteca",
        selector: "#tab-biblioteca .section-header .secondary-btn",
        title: "Actualizar la biblioteca",
        description: "Vuelve a consultar la carpeta de mods y refresca la lista de elementos instalados.",
    },
    {
        tab: "biblioteca",
        selector: "#library-list .list-item .secondary-btn",
        fallbackSelector: "#tab-biblioteca .section-header .secondary-btn",
        title: "Activar o desactivar un mod",
        description: "Cada fila permite cambiar el estado del mod entre activo y desactivado. La acción depende de que haya mods instalados.",
    },
    {
        tab: "skins",
        selector: "#tab-skins .skin-actions .panel-card:first-child .install-btn",
        title: "Subir una skin PNG",
        description: "Abre el selector de archivos para elegir una skin PNG y guardarla para tu perfil.",
    },
    {
        tab: "skins",
        selector: "#clone-nick-input",
        title: "Clonar una skin",
        description: "Escribe el nickname del jugador cuya skin quieres buscar.",
    },
    {
        tab: "skins",
        selector: "#tab-skins .skin-actions .panel-card:last-child .install-btn",
        title: "Aplicar Skin",
        description: "Busca y guarda la skin del nickname escrito; la vista previa se actualizará si se encuentra.",
    },
    {
        tab: "amigos",
        selector: "#social-email",
        title: "Cuenta de Amigos",
        description: "Crea una cuenta social propia del launcher o inicia sesión. No uses aquí tu contraseña de Minecraft/Microsoft.",
    },
    {
        tab: "amigos",
        selector: "#friend-username-input",
        title: "Buscar amigos",
        description: "Escribe el nickname exacto de otra cuenta del launcher para enviar una solicitud.",
    },
    {
        tab: "amigos",
        selector: "#friend-requests-incoming",
        title: "Aceptar solicitudes",
        description: "Las solicitudes recibidas se pueden aceptar o rechazar; las reglas de la base de datos validan quién puede responder.",
    },
    {
        tab: "amigos",
        selector: "#social-friends-list",
        title: "Tu círculo de amigos",
        description: "Fija a tus favoritos, filtra quién está en línea y guarda recuerdos privados de cada amistad. Las notas se quedan en este equipo.",
    },
    {
        tab: "amigos",
        selector: "#social-chat-input",
        title: "Chat privado",
        description: "Envía mensajes a amigos aceptados. La base de datos limita el acceso a la conversación entre sus participantes.",
    },
    {
        tab: "sugerencias",
        selector: "#suggestion-title",
        title: "Proponer una idea",
        description: "Comparte mejoras del launcher, mods, servidores o cualquier otra categoría. Las nuevas propuestas esperan aprobación antes de aparecer públicamente.",
    },
    {
        tab: "sugerencias",
        selector: "#suggestion-list",
        title: "Apoyar a la comunidad",
        description: "Explora ideas aprobadas y vota por las que te gustaría ver. También puedes revisar el estado de tus propuestas pendientes.",
    },
    {
        tab: "musica",
        selector: "#music-search",
        title: "Buscar en tu biblioteca",
        description: "Filtra los archivos locales y videos guardados por nombre. Usa el selector para ver toda la biblioteca, favoritos o una playlist.",
    },
    {
        tab: "musica",
        selector: "#music-playlist-name",
        title: "Crear una playlist",
        description: "Escribe un nombre y pulsa Crear playlist. Selecciona después esa playlist para filtrar o agregarle pistas.",
    },
    {
        tab: "musica",
        selector: "#music-playlist-target",
        title: "Organizar tus pistas",
        description: "Selecciona una playlist en este menú y pulsa Agregar a playlist junto a cualquier pista.",
    },
    {
        tab: "musica",
        selector: "#youtube-library-url",
        title: "Guardar un video oficial",
        description: "Pega el enlace de un video de YouTube y guárdalo en tu biblioteca. El launcher usa el reproductor oficial y no descarga canciones.",
    },
    {
        tab: "musica",
        selector: "#music-library-list .music-track-play",
        fallbackSelector: "#youtube-library-url",
        title: "Reproducir una pista",
        description: "Pulsa Reproducir en una pista local o video guardado. Los videos se controlan en su reproductor; el reproductor inferior controla audio local.",
    },
    {
        tab: "musica",
        selector: ".player-controls",
        title: "Controles de reproducción",
        description: "Estos controles manejan archivos de audio locales. Los videos de YouTube se controlan en su reproductor oficial.",
    },
    {
        tab: "musica",
        selector: "#volume-slider",
        title: "Volumen",
        description: "Ajusta el volumen del reproductor. El valor queda guardado para la próxima vez.",
    },
];

const tutorialTabNames = {
    inicio: "Inicio",
    servidores: "Servidores",
    instancias: "Instancias",
    modrinth: "Modrinth",
    biblioteca: "Biblioteca",
    skins: "Skins",
    amigos: "Amigos",
    sugerencias: "Sugerencias",
    musica: "Música",
};
const suggestionCategoryNames = {
    launcher: "Mejora del launcher",
    mods: "Mods",
    modpacks: "Modpacks",
    shaders: "Shaders y recursos",
    servers: "Servidores",
    friends: "Amigos y comunidad",
    music: "Música",
    other: "Otra idea",
};
const audio = document.getElementById("audio-player");
const ramSlider = document.getElementById("ram-slider");
const mcVersionSelect = document.getElementById("mc-version");
const mcLoaderSelect = document.getElementById("mc-loader");
const instVersionSelect = document.getElementById("inst-version");
const instLoaderSelect = document.getElementById("inst-loader");
const serverVersionSelect = document.getElementById("new-srv-version");
const volumeSlider = document.getElementById("volume-slider");
document.getElementById("new-srv-port").addEventListener("input", updateServerAddressDisplays);

window.addEventListener("pywebviewready", async () => {
    await initializeFirstRunSetup();
    await loadLauncherMeta();
    await populateMinecraftVersions();
    await restoreSavedSession();
    await checkUpdatesAutomatically();
    startUpdatePolling();
    await loadHomeMods();
    await searchMods();
    await loadInstances();
    await refreshLocalServers();
    await loadLocalServerIp();
    await loadLibrary();
    await loadMusic();
    await initializeSocialFriends();
});

window.addEventListener("resize", positionTutorialGuide);
const keyboardScrollAreas = [
    document.querySelector(".nav-scroll"),
    document.querySelector(".main-content"),
];
keyboardScrollAreas.forEach(area => {
    area.addEventListener("scroll", positionTutorialGuide, { passive: true });
    area.addEventListener("keydown", event => {
        if (
            event.altKey || event.ctrlKey || event.metaKey ||
            (event.target instanceof Element && event.target.closest("input, select, textarea, [contenteditable='true'], .tutorial-modal"))
        ) return;

        const step = 48;
        const movement = {
            ArrowDown: [0, step],
            ArrowUp: [0, -step],
            ArrowRight: [step, 0],
            ArrowLeft: [-step, 0],
        }[event.key];
        if (!movement) return;

        const maxLeft = area.scrollWidth - area.clientWidth;
        const maxTop = area.scrollHeight - area.clientHeight;
        const left = Math.max(0, Math.min(maxLeft, area.scrollLeft + movement[0]));
        const top = Math.max(0, Math.min(maxTop, area.scrollTop + movement[1]));
        if (left === area.scrollLeft && top === area.scrollTop) return;

        area.scrollTo({ left, top, behavior: "auto" });
        event.preventDefault();
    });
});
document.querySelector(".sidebar").addEventListener("scroll", positionTutorialGuide, { passive: true });
new MutationObserver(() => {
    const modal = document.getElementById("tutorial-modal");
    if (!modal || modal.classList.contains("hidden")) return;
    const step = tutorialSteps[tutorialStepIndex];
    if (getTutorialTarget(step) !== document.querySelector(".tutorial-focus")) {
        renderTutorialStep();
    } else {
        positionTutorialGuide();
    }
}).observe(document.querySelector(".main-content"), { childList: true, subtree: true });

function applySetupLanguage(language) {
    const selected = kraynorTranslations[language] ? language : "es";
    const text = kraynorTranslations[selected];
    document.documentElement.lang = selected;
    document.getElementById("setup-subtitle").textContent = text.setupSubtitle;
    document.getElementById("setup-language-label").textContent = text.setupLanguage;
    document.getElementById("setup-profile-label").textContent = text.setupProfile;
    document.getElementById("setup-path-label").textContent = text.setupPath;
    document.getElementById("setup-open-folder").textContent = text.setupOpenFolder;
    document.getElementById("setup-install-btn").textContent = text.setupInstall;
    document.querySelector('[data-setup-component="minecraft"]').textContent = text.setupMinecraft;
    document.querySelector('[data-setup-component="mods"]').textContent = text.setupMods;
    document.querySelector('[data-setup-component="music"]').textContent = text.setupMusic;
    document.querySelector('[data-setup-component="servers"]').textContent = text.setupServers;
    document.querySelector('[data-setup-component="profiles"]').textContent = text.setupProfiles;
    Object.entries(text.nav).forEach(([tab, label]) => {
        const button = document.querySelector(`[data-tab="${tab}"]`);
        if (button) button.textContent = label;
    });
    const playButtonLabel = document.getElementById("play-btn-label");
    if (playButtonLabel) playButtonLabel.textContent = text.play;
    const tutorialButton = document.querySelector(".tutorial-open-btn");
    if (tutorialButton) tutorialButton.textContent = text.tutorial;
    const profileOptions = document.querySelectorAll("#setup-profile option");
    if (profileOptions.length === 3) {
        if (selected === "en") {
            profileOptions[0].textContent = "Recommended · Everything included";
            profileOptions[1].textContent = "Gaming · Performance and mods";
            profileOptions[2].textContent = "Minimal · Essential only";
        } else if (selected === "pt") {
            profileOptions[0].textContent = "Recomendada · Tudo incluído";
            profileOptions[1].textContent = "Gaming · Desempenho e mods";
            profileOptions[2].textContent = "Mínima · Só o essencial";
        } else {
            profileOptions[0].textContent = "Recomendada · Todo incluido";
            profileOptions[1].textContent = "Gaming · Rendimiento y mods";
            profileOptions[2].textContent = "Mínima · Solo lo esencial";
        }
    }
}

function setSetupProfile(profile) {
    const checkboxes = [...document.querySelectorAll("#setup-components input[type='checkbox']")];
    if (profile === "minimal") {
        checkboxes.forEach(input => {
            input.checked = input.value === "minecraft" || input.value === "profiles";
        });
    } else if (profile === "gaming") {
        checkboxes.forEach(input => { input.checked = input.value !== "music"; });
    } else {
        checkboxes.forEach(input => { input.checked = true; });
    }
}

async function initializeFirstRunSetup() {
    const api = window.pywebview && window.pywebview.api;
    if (!api) return;
    try {
        const status = await api.get_setup_status();
        setupComplete = Boolean(status && status.complete);
        if (setupComplete) {
            applySetupLanguage(status.language || "es");
            document.getElementById("setup-screen").classList.add("hidden");
            return;
        }

        const screen = document.getElementById("setup-screen");
        screen.classList.remove("hidden");
        document.getElementById("setup-language").value = status.language || "es";
        document.getElementById("setup-profile").value = status.profile || "recommended";
        document.getElementById("setup-path").value = status.install_path || "";
        applySetupLanguage(status.language || "es");
        setSetupProfile(status.profile || "recommended");

        document.getElementById("setup-language").addEventListener("change", event => {
            applySetupLanguage(event.target.value);
        });
        document.getElementById("setup-profile").addEventListener("change", event => {
            setSetupProfile(event.target.value);
        });
        document.getElementById("setup-open-folder").addEventListener("click", async () => {
            const result = await api.open_install_folder(document.getElementById("setup-path").value);
            document.getElementById("setup-status").textContent = result && result.msg ? result.msg : "";
        });
        document.getElementById("setup-install-btn").addEventListener("click", async () => {
            const button = document.getElementById("setup-install-btn");
            const statusEl = document.getElementById("setup-status");
            button.disabled = true;
            statusEl.textContent = "Preparando carpetas y componentes...";
            const components = [...document.querySelectorAll("#setup-components input:checked")].map(input => input.value);
            try {
                const result = await api.prepare_launcher_setup(
                    document.getElementById("setup-path").value,
                    document.getElementById("setup-language").value,
                    document.getElementById("setup-profile").value,
                    components,
                );
                if (!result || !result.ok) {
                    statusEl.textContent = result && result.msg ? result.msg : "No se pudo completar la instalación.";
                    button.disabled = false;
                    return;
                }
                setupComplete = true;
                applySetupLanguage(result.language || "es");
                statusEl.textContent = result.msg;
                setTimeout(() => document.getElementById("setup-screen").classList.add("hidden"), 450);
            } catch (error) {
                statusEl.textContent = `No se pudo completar la instalación: ${error instanceof Error ? error.message : String(error)}`;
                button.disabled = false;
            }
        });
    } catch (error) {
        document.getElementById("setup-status").textContent =
            `No se pudo comprobar la instalación: ${error instanceof Error ? error.message : String(error)}`;
    }
}

async function loadLauncherMeta() {
    const meta = await window.pywebview.api.get_launcher_meta();
    if (!meta) return;
    document.title = meta.launcher_name || "Kraynor";
    const versionTag = `v${meta.launcher_version}`;
    document.getElementById("launcher-version-tag").textContent = versionTag;
    document.getElementById("sidebar-version-top").textContent = versionTag;
    document.getElementById("topbar-version").textContent = `Launcher ${versionTag}`;
    document.getElementById("sidebar-top-author").textContent = `Creado por ${meta.author}`;
    document.getElementById("sidebar-footer-author").textContent = `Creado por ${meta.author}`;
    document.getElementById("topbar-author").textContent = `Creado por ${meta.author}`;
}

async function populateMinecraftVersions() {
    const versions = await window.pywebview.api.get_available_minecraft_versions();
    if (!Array.isArray(versions) || versions.length === 0) return;

    mcVersionSelect.innerHTML = "";
    instVersionSelect.innerHTML = "";
    serverVersionSelect.innerHTML = "";

    versions.forEach(ver => {
        const opt1 = document.createElement("option");
        opt1.value = ver;
        opt1.textContent = `Minecraft ${ver}`;
        mcVersionSelect.appendChild(opt1);

        const opt2 = document.createElement("option");
        opt2.value = ver;
        opt2.textContent = ver;
        instVersionSelect.appendChild(opt2);

        const serverOption = document.createElement("option");
        serverOption.value = ver;
        serverOption.textContent = ver;
        serverVersionSelect.appendChild(serverOption);
    });
    serverVersionSelect.value = mcVersionSelect.value || versions[0];
}

async function checkUpdatesAutomatically(manual = false) {
    const status = document.getElementById("update-check-status");
    const checkButton = document.getElementById("check-updates-btn");
    if (updateCheckInProgress || updateInProgress) return;
    if (pendingUpdate) {
        status.textContent = `v${pendingUpdate.latest_version} lista para actualizar`;
        return;
    }

    const api = window.pywebview && window.pywebview.api;
    if (!api) {
        status.textContent = "La API no está lista para buscar actualizaciones";
        return;
    }

    updateCheckInProgress = true;
    checkButton.disabled = true;
    status.textContent = "Buscando actualizaciones...";
    try {
        const info = await api.check_launcher_update();
        const checkedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        if (!info || info.ok === false) {
            throw new Error(info && info.notes ? info.notes : "La respuesta del actualizador no es válida.");
        }
        if (!info.has_update) {
            status.textContent =
                `KRAYNOR está actualizado (v${info.current_version}) · revisado ${checkedAt} · cada 2 min mientras está abierto`;
            return;
        }
        if (!info.download_url || !info.sha256) {
            throw new Error("La actualización no contiene un enlace seguro y una suma de verificación.");
        }

        pendingUpdate = info;
        status.textContent = `Nueva versión v${info.latest_version} · revisado ${checkedAt}`;
        document.getElementById("update-title").textContent =
            `Nueva versión disponible: v${info.latest_version} (actual v${info.current_version})`;
        document.getElementById("update-notes").textContent =
            `${info.notes || "Hay mejoras disponibles."} Se instalará automáticamente al cerrar Minecraft.`;
        document.getElementById("update-banner").classList.remove("hidden");
        const button = document.getElementById("update-now-btn");
        const gameRunning = await window.pywebview.api.is_minecraft_running();
        if (gameRunning) {
            button.disabled = true;
            button.textContent = "Esperando a Minecraft...";
            document.getElementById("update-progress-status").textContent =
                "La actualización se aplicará cuando cierres todas las ventanas de Minecraft.";
            return;
        }
        await triggerLauncherUpdate();
    } catch (error) {
        const checkedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const detail = error instanceof Error ? error.message : String(error);
        status.textContent =
            `${manual ? "La búsqueda manual" : "La comprobación automática"} falló a las ${checkedAt}; reintentaré en 2 min: ${detail}`;
    } finally {
        updateCheckInProgress = false;
        checkButton.disabled = updateInProgress;
    }
}

function startUpdatePolling() {
    if (updateCheckTimer) clearInterval(updateCheckTimer);
    updateCheckTimer = setInterval(() => checkUpdatesAutomatically(), 2 * 60 * 1000);
}

async function triggerLauncherUpdate() {
    if (!pendingUpdate || !pendingUpdate.download_url || updateInProgress) return;
    updateInProgress = true;
    const button = document.getElementById("update-now-btn");
    button.disabled = true;
    button.textContent = "Actualizando...";
    updateLauncherProgress("Iniciando descarga de la actualización...", 5);
    try {
        const result = await window.pywebview.api.apply_launcher_update(
            pendingUpdate.download_url,
            pendingUpdate.cleanup_paths || [],
            pendingUpdate.sha256
        );
        if (result && result.waiting) {
            updateInProgress = false;
            button.disabled = true;
            button.textContent = "Esperando a Minecraft...";
            document.getElementById("update-progress-box").classList.add("hidden");
            document.getElementById("update-notes").textContent =
                `${result.msg || "La actualización está en espera."} Se instalará automáticamente al cerrar Minecraft.`;
        }
    } catch (error) {
        updateInProgress = false;
        failLauncherUpdate(`No se pudo iniciar la actualización: ${error instanceof Error ? error.message : String(error)}`);
    }
}

async function onMinecraftClosed() {
    if (!pendingUpdate || updateInProgress || !window.pywebview || !window.pywebview.api) return;
    try {
        if (await window.pywebview.api.is_minecraft_running()) return;
        document.getElementById("update-notes").textContent =
            "Minecraft se cerró. La actualización se instalará automáticamente.";
        await triggerLauncherUpdate();
    } catch (error) {
        document.getElementById("update-notes").textContent =
            `No se pudo iniciar la actualización pendiente: ${error instanceof Error ? error.message : String(error)}`;
    }
}

function updateLauncherProgress(statusText, percent) {
    const box = document.getElementById("update-progress-box");
    const safePercent = Math.min(100, Math.max(0, Number(percent) || 0));
    box.classList.remove("hidden");
    document.getElementById("update-progress-status").textContent = statusText;
    document.getElementById("update-progress-percent").textContent = `${safePercent}%`;
    document.getElementById("update-progress-fill").style.width = `${safePercent}%`;
}

function failLauncherUpdate(errorMessage) {
    updateInProgress = false;
    updateLauncherProgress(errorMessage, 0);
    document.getElementById("update-now-btn").disabled = false;
    document.getElementById("update-now-btn").textContent = "Reintentar actualización";
}

// --- SESIÓN Y CONFIGURACIÓN PERSISTENTE ---
async function restoreSavedSession() {
    const cfg = await window.pywebview.api.get_config();
    if (!cfg) return;

    document.getElementById("username").value = cfg.username || "Jugador123";
    document.getElementById("account-mode").value = cfg.account_mode || "offline";
    mcLoaderSelect.value = ["vanilla", "fabric", "forge", "neoforge", "quilt"].includes(cfg.loader)
        ? cfg.loader
        : "vanilla";
    mcLoaderSelect.dispatchEvent(new Event("change"));

    if (cfg.version) {
        if (![...mcVersionSelect.options].some(opt => opt.value === cfg.version)) {
            const extra = document.createElement("option");
            extra.value = cfg.version;
            extra.textContent = `Minecraft ${cfg.version}`;
            mcVersionSelect.prepend(extra);
        }
        mcVersionSelect.value = cfg.version;
        if ([...serverVersionSelect.options].some(opt => opt.value === cfg.version)) {
            serverVersionSelect.value = cfg.version;
        }
    }

    if (cfg.ram) {
        ramSlider.value = cfg.ram;
        document.getElementById("ram-val").innerText = cfg.ram;
    }

    if (typeof cfg.volume === "number") {
        audio.volume = cfg.volume;
        volumeSlider.value = cfg.volume;
    }

    hideTutorialAtStart = Boolean(cfg.hide_tutorial);
    document.getElementById("hide-tutorial-checkbox").checked = hideTutorialAtStart;
    const savedSkin = await window.pywebview.api.get_saved_skin();
    savedSkinDataUrl = savedSkin && savedSkin.ok ? savedSkin.data_url : "";
    savedSkinPreviewUrl = savedSkin && savedSkin.ok ? savedSkin.preview_url || "" : "";

    updateProfileUI();
    renderSessionStatus(Boolean(cfg.logged_in), cfg.username, cfg.account_mode);
    if (!hideTutorialAtStart && setupComplete) showTutorial();
}

function renderSessionStatus(loggedIn, nick, mode) {
    const statusEl = document.getElementById("session-status");
    const loginBtn = document.getElementById("login-btn");
    const modoLabel = mode === "premium" ? "Premium" : "No-Premium";

    if (mode === "premium") {
        statusEl.innerText = "Microsoft Premium aún no está disponible.";
        statusEl.classList.remove("active");
        loginBtn.innerText = "Iniciar sesión";
        return;
    }

    if (loggedIn) {
        statusEl.innerText = `Sesión guardada: ${nick} (${modoLabel})`;
        statusEl.classList.add("active");
        loginBtn.innerText = "Actualizar sesión";
    } else {
        statusEl.innerText = "Sesión no guardada";
        statusEl.classList.remove("active");
        loginBtn.innerText = "Iniciar sesión";
    }
}

function showTutorial() {
    const modal = document.getElementById("tutorial-modal");
    if (!modal) return;
    document.getElementById("hide-tutorial-checkbox").checked = hideTutorialAtStart;
    tutorialStepIndex = 0;
    renderTutorialStep();
    modal.classList.remove("hidden");
}

async function closeTutorial() {
    await saveTutorialPreference();
    document.getElementById("tutorial-modal").classList.add("hidden");
    document.querySelectorAll(".nav-btn").forEach(button => button.classList.remove("tutorial-current"));
    document.querySelectorAll(".tutorial-focus").forEach(element => element.classList.remove("tutorial-focus"));
}

function renderTutorialStep() {
    const step = tutorialSteps[tutorialStepIndex];
    const tabButton = document.querySelector(`[data-tab="${step.tab}"]`);
    const activeView = document.getElementById(`tab-${step.tab}`);
    if (tabButton && activeView && !activeView.classList.contains("active")) {
        switchTab(step.tab, tabButton, true);
    }

    const sectionSteps = tutorialSteps.filter(item => item.tab === step.tab);
    const sectionIndex = sectionSteps.findIndex(item => item === step) + 1;
    document.getElementById("tutorial-step-title").textContent = step.title;
    document.getElementById("tutorial-step-description").textContent = step.description;
    document.getElementById("tutorial-step-hint").textContent =
        "Puedes usar el control resaltado de verdad; la guía seguirá abierta. Pulsa Siguiente cuando quieras continuar.";
    document.getElementById("tutorial-section-label").textContent =
        `${tutorialTabNames[step.tab]} · ${sectionIndex}/${sectionSteps.length}`;
    document.getElementById("tutorial-step-count").textContent =
        `${tutorialStepIndex + 1} / ${tutorialSteps.length}`;
    document.getElementById("tutorial-progress-fill").style.width =
        `${((tutorialStepIndex + 1) / tutorialSteps.length) * 100}%`;
    document.getElementById("tutorial-previous-btn").disabled = tutorialStepIndex === 0;
    document.getElementById("tutorial-next-btn").textContent =
        tutorialStepIndex === tutorialSteps.length - 1 ? "¡Listo!" : "Siguiente";
    document.querySelectorAll(".nav-btn").forEach(button => button.classList.remove("tutorial-current"));
    document.querySelectorAll(".tutorial-focus").forEach(element => element.classList.remove("tutorial-focus"));
    if (tabButton) {
        tabButton.classList.add("tutorial-current");
    }

    const target = getTutorialTarget(step);
    if (target) {
        target.classList.add("tutorial-focus");
        target.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    const indicators = document.getElementById("tutorial-indicators");
    indicators.textContent = "";
    Object.entries(tutorialTabNames).forEach(([tab, tabName]) => {
        const indicator = document.createElement("span");
        indicator.className = tab === step.tab ? "tutorial-indicator active" : "tutorial-indicator";
        indicator.setAttribute("aria-label", `Pestaña ${tabName}`);
        indicators.appendChild(indicator);
    });
    requestAnimationFrame(positionTutorialGuide);
}

function getTutorialTarget(step) {
    const target = document.querySelector(step.selector);
    if (target && target.getClientRects().length > 0) return target;

    const fallback = step.fallbackSelector ? document.querySelector(step.fallbackSelector) : null;
    return fallback && fallback.getClientRects().length > 0
        ? fallback
        : document.getElementById(`tab-${step.tab}`);
}

function positionTutorialGuide() {
    const modal = document.getElementById("tutorial-modal");
    if (!modal || modal.classList.contains("hidden")) return;

    const step = tutorialSteps[tutorialStepIndex];
    const target = getTutorialTarget(step);
    const spotlight = document.getElementById("tutorial-spotlight");
    const card = modal.querySelector(".tutorial-card");
    if (!target || !spotlight || !card) return;

    const targetRect = target.getBoundingClientRect();
    const sidebarRect = document.querySelector(".sidebar").getBoundingClientRect();
    const margin = 12;
    const gap = 16;
    const inset = 7;
    spotlight.style.left = `${Math.max(4, targetRect.left - inset)}px`;
    spotlight.style.top = `${Math.max(4, targetRect.top - inset)}px`;
    spotlight.style.width = `${Math.min(window.innerWidth - 8, targetRect.width + inset * 2)}px`;
    spotlight.style.height = `${targetRect.height + inset * 2}px`;

    const rightSpace = window.innerWidth - targetRect.right - gap - margin;
    const leftSpace = targetRect.left - gap - margin;
    let cardWidth = Math.min(520, window.innerWidth - margin * 2);
    let cardLeft;
    if (rightSpace >= 240 && rightSpace >= leftSpace) {
        cardWidth = Math.min(cardWidth, rightSpace);
        cardLeft = targetRect.right + gap;
    } else if (leftSpace >= 240) {
        cardWidth = Math.min(cardWidth, leftSpace);
        cardLeft = targetRect.left - cardWidth - gap;
    } else {
        cardLeft = Math.max(margin, Math.min(sidebarRect.right + gap, window.innerWidth - cardWidth - margin));
    }
    card.style.width = `${cardWidth}px`;
    card.style.left = `${cardLeft}px`;

    const cardHeight = card.offsetHeight;
    const maxTop = Math.max(margin, window.innerHeight - cardHeight - margin);
    const horizontalOverlap = cardLeft < targetRect.right && cardLeft + cardWidth > targetRect.left;
    const belowTarget = targetRect.bottom + gap;
    const aboveTarget = targetRect.top - cardHeight - gap;
    let preferredTop = targetRect.top + targetRect.height / 2 - cardHeight / 2;
    if (horizontalOverlap) {
        if (belowTarget + cardHeight <= window.innerHeight - margin) {
            preferredTop = belowTarget;
        } else if (aboveTarget >= margin) {
            preferredTop = aboveTarget;
        }
    }
    const cardTop = Math.min(Math.max(preferredTop, margin), maxTop);
    card.style.top = `${cardTop}px`;
}

function focusTutorialTarget() {
    const step = tutorialSteps[tutorialStepIndex];
    const target = getTutorialTarget(step);
    if (!target) return;
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    const focusable = target.matches("button, input, select, textarea, a, [tabindex]")
        ? target
        : target.querySelector("button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a, [tabindex]");
    if (focusable && !focusable.disabled) focusable.focus({ preventScroll: true });
    positionTutorialGuide();
}

function previousTutorialStep() {
    if (tutorialStepIndex === 0) return;
    tutorialStepIndex -= 1;
    renderTutorialStep();
}

async function nextTutorialStep() {
    if (tutorialStepIndex === tutorialSteps.length - 1) {
        await closeTutorial();
        return;
    }
    tutorialStepIndex += 1;
    renderTutorialStep();
}

async function saveTutorialPreference(checked) {
    const checkbox = document.getElementById("hide-tutorial-checkbox");
    hideTutorialAtStart = typeof checked === "boolean" ? checked : checkbox.checked;
    const status = document.getElementById("tutorial-save-status");
    if (!window.pywebview || !window.pywebview.api) {
        if (status) status.textContent = "La API del launcher no está lista.";
        return;
    }

    try {
        await window.pywebview.api.save_config({ hide_tutorial: hideTutorialAtStart });
        if (status) status.textContent = "Preferencia guardada.";
    } catch (error) {
        if (status) {
            status.textContent = `No se pudo guardar: ${error instanceof Error ? error.message : String(error)}`;
        }
    }
}

async function loginUser() {
    const nick = document.getElementById("username").value.trim();
    const mode = document.getElementById("account-mode").value;
    const loginButton = document.getElementById("login-btn");
    const sessionStatus = document.getElementById("session-status");
    if (!window.pywebview || !window.pywebview.api) {
        sessionStatus.textContent = "La API del launcher no está lista.";
        return;
    }

    loginButton.disabled = true;
    try {
        const res = await window.pywebview.api.login_account(nick, mode);
        if (!res || !res.ok) {
            sessionStatus.textContent = res && res.msg ? res.msg : "No se pudo iniciar la sesión.";
            sessionStatus.classList.remove("active");
            return;
        }

        updateProfileUI();
        renderSessionStatus(true, res.config.username, res.config.account_mode);
    } catch (error) {
        sessionStatus.textContent = `No se pudo iniciar la sesión: ${error instanceof Error ? error.message : String(error)}`;
        sessionStatus.classList.remove("active");
    } finally {
        loginButton.disabled = false;
    }
}

// --- NAVEGACIÓN ENTRE PESTAÑAS ---
function switchTab(tabName, btnElement, fromTutorial = false) {
    document.querySelectorAll(".tab-view").forEach(view => view.classList.remove("active"));
    document.querySelectorAll(".nav-btn").forEach(btn => btn.classList.remove("active"));

    const targetView = document.getElementById(`tab-${tabName}`);
    if (targetView) targetView.classList.add("active");
    if (btnElement) btnElement.classList.add("active");

    if (tabName === "servidores") refreshLocalServers();
    if (tabName === "biblioteca") loadLibrary();
    if (tabName === "instancias") loadInstances();
    if (tabName === "amigos") refreshSocialData();
    if (tabName === "sugerencias") {
        refreshSuggestionBoard();
        loadSuggestionMods();
    }
    if (tabName === "administracion") loadAdminPanel();

    const modal = document.getElementById("tutorial-modal");
    if (!fromTutorial && modal && !modal.classList.contains("hidden")) {
        const stepIndex = tutorialSteps.findIndex(step => step.tab === tabName);
        if (stepIndex !== -1) {
            tutorialStepIndex = stepIndex;
            renderTutorialStep();
        }
    }
}

// --- AMIGOS ONLINE ---
function setSocialStatus(message) {
    document.getElementById("social-status").textContent = message;
}

function setSocialAccount(profile) {
    socialUser = profile || null;
    document.getElementById("admin-nav-btn").classList.add("hidden");
    document.getElementById("admin-owner-controls").classList.add("hidden");
    document.getElementById("admin-role").textContent = "—";
    document.getElementById("admin-pending-suggestion-count").textContent = "0";
    document.getElementById("admin-pending-event-count").textContent = "0";
    document.getElementById("admin-suggestions").replaceChildren();
    document.getElementById("admin-events").replaceChildren();
    document.getElementById("admin-list").replaceChildren();
    document.getElementById("admin-suspended-list").replaceChildren();
    document.getElementById("social-login-panel").classList.toggle("hidden", Boolean(socialUser));
    document.getElementById("social-logged-panel").classList.toggle("hidden", !socialUser);
    document.getElementById("social-features-panel").classList.toggle("hidden", !socialUser);
    document.getElementById("suggestion-submit-btn").disabled = !socialUser;
    if (socialUser) {
        document.getElementById("social-current-name").textContent = socialUser.display_name || socialUser.username;
        document.getElementById("social-current-handle").textContent = `@${socialUser.username}`;
        document.getElementById("suggestion-status").textContent = "Conectado: puedes enviar y votar ideas.";
    } else {
        selectedSocialFriend = null;
        socialFriendFavorites = new Set();
        socialFriendNotes = {};
        suggestionItems = [];
        document.getElementById("social-chat-title").textContent = "Chat privado";
        document.getElementById("social-chat-messages").replaceChildren();
        document.getElementById("social-friend-note").value = "";
        document.getElementById("social-friend-note").disabled = true;
        document.getElementById("social-friend-note-save").disabled = true;
        document.getElementById("suggestion-status").textContent = "Inicia sesión en Amigos para ver, enviar y votar sugerencias.";
        renderSuggestionFeed();
    }
}

function addAdminEmptyState(container, message) {
    const empty = document.createElement("p");
    empty.className = "helper-text";
    empty.textContent = message;
    container.appendChild(empty);
}

function addAdminActionButton(container, label, className, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", action);
    container.appendChild(button);
    return button;
}

function renderAdminDashboard(dashboard) {
    const pendingSuggestions = Array.isArray(dashboard.pending_suggestions)
        ? dashboard.pending_suggestions
        : [];
    const pendingEvents = Array.isArray(dashboard.pending_events)
        ? dashboard.pending_events
        : [];
    const administrators = Array.isArray(dashboard.administrators)
        ? dashboard.administrators
        : [];
    const suspendedAccounts = Array.isArray(dashboard.suspended_accounts)
        ? dashboard.suspended_accounts
        : [];
    const suggestionList = document.getElementById("admin-suggestions");
    const eventList = document.getElementById("admin-events");
    const administratorList = document.getElementById("admin-list");
    const suspendedList = document.getElementById("admin-suspended-list");

    document.getElementById("admin-role").textContent =
        dashboard.role === "owner" ? "Propietario" : "Moderador";
    document.getElementById("admin-pending-suggestion-count").textContent =
        String(pendingSuggestions.length);
    document.getElementById("admin-pending-event-count").textContent =
        String(pendingEvents.length);
    document.getElementById("admin-owner-controls").classList.toggle(
        "hidden",
        dashboard.role !== "owner"
    );

    suggestionList.replaceChildren();
    if (pendingSuggestions.length === 0) {
        addAdminEmptyState(suggestionList, "No hay sugerencias pendientes.");
    }
    pendingSuggestions.forEach(item => {
        const card = document.createElement("article");
        card.className = "admin-item";
        const title = document.createElement("h5");
        title.textContent = item.title || "Sugerencia";
        const details = document.createElement("p");
        details.textContent = item.details || "";
        const author = document.createElement("small");
        author.textContent =
            `${item.author_display_name || item.author_username || "Usuario"} · ` +
            `${suggestionCategoryNames[item.category] || item.category || "Otra"} · ` +
            `${item.created_at ? new Date(item.created_at).toLocaleString() : ""}`;
        const actions = document.createElement("div");
        actions.className = "admin-item-actions";
        addAdminActionButton(actions, "Aprobar", "install-btn", () =>
            updateAdminSuggestion(item.id, "approved")
        );
        addAdminActionButton(actions, "Rechazar", "secondary-btn", () =>
            updateAdminSuggestion(item.id, "rejected")
        );
        card.append(title, details, author, actions);
        suggestionList.appendChild(card);
    });

    eventList.replaceChildren();
    if (pendingEvents.length === 0) {
        addAdminEmptyState(eventList, "No hay intentos pendientes de revisión.");
    }
    pendingEvents.forEach(item => {
        const card = document.createElement("article");
        card.className = "admin-item";
        const title = document.createElement("h5");
        title.textContent = item.context === "chat" ? "Mensaje bloqueado" : "Sugerencia bloqueada";
        const metadata = document.createElement("small");
        metadata.textContent =
            `${item.username || item.user_id || "Usuario"} · ` +
            `${item.created_at ? new Date(item.created_at).toLocaleString() : ""}`;
        const attemptedText = document.createElement("p");
        attemptedText.textContent = item.attempted_text || "";
        const note = document.createElement("textarea");
        note.maxLength = 500;
        note.placeholder = "Nota privada opcional (máx. 500 caracteres)";
        note.setAttribute("aria-label", "Nota privada de moderación");
        const actions = document.createElement("div");
        actions.className = "admin-item-actions";
        addAdminActionButton(actions, "Revisado", "install-btn", () =>
            reviewAdminEvent(item.id, "reviewed", note.value)
        );
        addAdminActionButton(actions, "Descartar", "secondary-btn", () =>
            reviewAdminEvent(item.id, "dismissed", note.value)
        );
        card.append(title, metadata, attemptedText, note, actions);
        eventList.appendChild(card);
    });

    administratorList.replaceChildren();
    if (administrators.length === 0) {
        addAdminEmptyState(administratorList, "No hay administradores adicionales.");
    }
    administrators.forEach(administrator => {
        const row = document.createElement("div");
        row.className = "admin-item";
        const name = document.createElement("h5");
        name.textContent =
            `${administrator.display_name || administrator.username || "Cuenta"} · ` +
            `${administrator.role === "owner" ? "Propietario" : "Moderador"}`;
        const id = document.createElement("small");
        id.textContent = administrator.user_id || "";
        row.append(name, id);
        if (dashboard.role === "owner" && administrator.role === "moderator") {
            const actions = document.createElement("div");
            actions.className = "admin-item-actions";
            addAdminActionButton(actions, "Quitar moderador", "secondary-btn", () =>
                setAdminModerator(administrator.user_id, false)
            );
            row.appendChild(actions);
        }
        administratorList.appendChild(row);
    });

    suspendedList.replaceChildren();
    if (dashboard.role === "owner" && suspendedAccounts.length === 0) {
        addAdminEmptyState(suspendedList, "No hay cuentas sociales suspendidas.");
    }
    suspendedAccounts.forEach(account => {
        const row = document.createElement("div");
        row.className = "admin-item";
        const name = document.createElement("h5");
        name.textContent = account.username || account.user_id || "Cuenta";
        const reason = document.createElement("p");
        reason.textContent = account.reason || "Sin motivo";
        const date = document.createElement("small");
        date.textContent = account.suspended_at
            ? `Suspendida: ${new Date(account.suspended_at).toLocaleString()}`
            : "";
        const actions = document.createElement("div");
        actions.className = "admin-item-actions";
        addAdminActionButton(actions, "Reactivar", "secondary-btn", () =>
            setSocialSuspension(account.user_id, false)
        );
        row.append(name, reason, date, actions);
        suspendedList.appendChild(row);
    });
}

function clearAdminDashboard() {
    document.getElementById("admin-owner-controls").classList.add("hidden");
    document.getElementById("admin-role").textContent = "—";
    document.getElementById("admin-pending-suggestion-count").textContent = "0";
    document.getElementById("admin-pending-event-count").textContent = "0";
    document.getElementById("admin-suggestions").replaceChildren();
    document.getElementById("admin-events").replaceChildren();
    document.getElementById("admin-list").replaceChildren();
    document.getElementById("admin-suspended-list").replaceChildren();
}

async function refreshAdminAccess() {
    const adminButton = document.getElementById("admin-nav-btn");
    adminButton.classList.add("hidden");
    if (!socialUser || !window.pywebview || !window.pywebview.api) return;

    try {
        const dashboard = await window.pywebview.api.social_get_admin_dashboard();
        if (!dashboard || typeof dashboard.authorized !== "boolean") {
            throw new Error("Supabase devolvió permisos de administración no válidos.");
        }
        if (!dashboard.authorized) {
            clearAdminDashboard();
            document.getElementById("admin-status").textContent =
                "Esta cuenta no tiene permisos de administración.";
            return;
        }
        if (!["owner", "moderator"].includes(dashboard.role)) {
            throw new Error("El rol recibido no es válido.");
        }
        adminButton.classList.remove("hidden");
        document.getElementById("admin-status").textContent =
            "Acceso autorizado. Los cambios quedan guardados en Supabase.";
        renderAdminDashboard(dashboard);
    } catch (error) {
        clearAdminDashboard();
        document.getElementById("admin-status").textContent =
            `No se pudo comprobar el acceso: ${error instanceof Error ? error.message : String(error)}`;
        setSocialStatus(
            `No se pudieron cargar los permisos del panel: ${error instanceof Error ? error.message : String(error)}`
        );
    }
}

async function loadAdminPanel() {
    if (!socialUser) {
        document.getElementById("admin-status").textContent =
            "Inicia sesión con una cuenta autorizada para usar este panel.";
        return;
    }
    document.getElementById("admin-status").textContent = "Cargando información privada...";
    await refreshAdminAccess();
}

async function updateAdminSuggestion(suggestionId, status) {
    try {
        await window.pywebview.api.social_admin_set_suggestion_status(suggestionId, status);
        document.getElementById("admin-status").textContent =
            status === "approved" ? "Sugerencia aprobada." : "Sugerencia rechazada.";
        await refreshAdminAccess();
        await refreshSuggestionBoard();
    } catch (error) {
        document.getElementById("admin-status").textContent =
            `No se pudo moderar la sugerencia: ${error instanceof Error ? error.message : String(error)}`;
    }
}

async function reviewAdminEvent(eventId, reviewStatus, note) {
    try {
        await window.pywebview.api.social_admin_review_event(eventId, reviewStatus, note);
        document.getElementById("admin-status").textContent =
            reviewStatus === "reviewed" ? "Evento marcado como revisado." : "Evento descartado.";
        await refreshAdminAccess();
    } catch (error) {
        document.getElementById("admin-status").textContent =
            `No se pudo guardar la revisión: ${error instanceof Error ? error.message : String(error)}`;
    }
}

async function changeModeratorRole(isModerator) {
    const userId = document.getElementById("admin-user-uuid").value.trim();
    await setAdminModerator(userId, isModerator);
}

async function setAdminModerator(userId, isModerator) {
    try {
        await window.pywebview.api.social_admin_set_moderator(userId, isModerator);
        document.getElementById("admin-user-uuid").value = "";
        document.getElementById("admin-status").textContent =
            isModerator ? "Permisos de moderador asignados." : "Permisos de moderador retirados.";
        await refreshAdminAccess();
    } catch (error) {
        document.getElementById("admin-status").textContent =
            `No se pudo cambiar el administrador: ${error instanceof Error ? error.message : String(error)}`;
    }
}

async function changeSocialSuspension(suspended) {
    const userId = document.getElementById("admin-user-uuid").value.trim();
    const reason = document.getElementById("admin-suspension-reason").value.trim();
    await setSocialSuspension(userId, suspended, reason);
}

async function setSocialSuspension(userId, suspended, reason = "") {
    try {
        await window.pywebview.api.social_admin_set_suspension(userId, suspended, reason);
        document.getElementById("admin-user-uuid").value = "";
        document.getElementById("admin-suspension-reason").value = "";
        document.getElementById("admin-status").textContent = suspended
            ? "Cuenta social suspendida. El juego offline sigue disponible."
            : "Cuenta social reactivada.";
        await refreshAdminAccess();
    } catch (error) {
        document.getElementById("admin-status").textContent =
            `No se pudo cambiar la suspensión: ${error instanceof Error ? error.message : String(error)}`;
    }
}

async function loadSocialFriendPreferences(ownerId) {
    try {
        const savedConfig = await window.pywebview.api.get_config();
        const allPreferences = savedConfig.social_friend_preferences;
        const preferences = allPreferences && typeof allPreferences === "object" && !Array.isArray(allPreferences)
            ? allPreferences[ownerId]
            : null;
        socialFriendFavorites = new Set(
            preferences && Array.isArray(preferences.favorites)
                ? preferences.favorites.filter(id => typeof id === "string")
                : []
        );
        const notes = preferences && preferences.notes;
        socialFriendNotes = notes && typeof notes === "object" && !Array.isArray(notes)
            ? Object.fromEntries(Object.entries(notes).filter(([id, note]) => typeof id === "string" && typeof note === "string"))
            : {};
        renderSocialFriends();
    } catch (error) {
        socialFriendFavorites = new Set();
        socialFriendNotes = {};
        setSocialStatus(`No se pudieron cargar tus preferencias locales: ${error instanceof Error ? error.message : String(error)}`);
    }
}

async function initializeSocialFriends() {
    const api = window.pywebview && window.pywebview.api;
    if (!api) return;
    try {
        const config = await api.get_social_config();
        const status = document.getElementById("social-config-status");
        status.textContent = config.configured
            ? "Conexión lista. Crea una cuenta social o inicia sesión."
            : config.message;
        document.getElementById("social-signup-btn").disabled = !config.configured;
        document.getElementById("social-login-btn").disabled = !config.configured;
        if (!config.configured) return;

        const session = await api.social_get_session();
        if (session.logged_in) {
            setSocialAccount(session.profile);
            await refreshAdminAccess();
            await loadSocialFriendPreferences(session.profile.id);
            startSocialPolling();
            await refreshSocialData();
            await refreshSuggestionBoard();
        }
    } catch (error) {
        setSocialStatus(`No se pudo iniciar Amigos: ${error instanceof Error ? error.message : String(error)}`);
    }
}

async function socialSignUp() {
    const email = document.getElementById("social-email").value.trim();
    const password = document.getElementById("social-password").value;
    const username = document.getElementById("social-signup-username").value.trim();
    const displayName = document.getElementById("social-signup-display").value.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) {
        setSocialStatus("El nickname debe tener de 3 a 16 caracteres: letras sin acentos, números o guion bajo (_).");
        return;
    }
    if (password.length < 8) {
        setSocialStatus("La contraseña debe tener al menos 8 caracteres.");
        return;
    }
    try {
        const result = await window.pywebview.api.social_sign_up(email, password, username, displayName);
        document.getElementById("social-password").value = "";
        if (result.needs_email_confirmation) {
            setSocialStatus(result.msg);
            return;
        }
        setSocialAccount(result.profile);
        await refreshAdminAccess();
        await loadSocialFriendPreferences(result.profile.id);
        startSocialPolling();
        setSocialStatus("Cuenta creada e iniciada correctamente.");
        await refreshSocialData();
        await refreshSuggestionBoard();
    } catch (error) {
        setSocialStatus(`No se pudo crear la cuenta: ${error instanceof Error ? error.message : String(error)}`);
    }
}

async function socialLogin() {
    const email = document.getElementById("social-email").value.trim();
    const password = document.getElementById("social-password").value;
    try {
        const result = await window.pywebview.api.social_login(email, password);
        document.getElementById("social-password").value = "";
        setSocialAccount(result.profile);
        await refreshAdminAccess();
        await loadSocialFriendPreferences(result.profile.id);
        startSocialPolling();
        setSocialStatus("Sesión de Amigos iniciada.");
        await refreshSocialData();
        await refreshSuggestionBoard();
    } catch (error) {
        setSocialStatus(`No se pudo iniciar sesión: ${error instanceof Error ? error.message : String(error)}`);
    }
}

async function socialLogout() {
    stopSocialPolling();
    try {
        await window.pywebview.api.social_logout();
        setSocialStatus("Sesión de Amigos cerrada.");
    } catch (error) {
        setSocialStatus(`Se cerró la sesión local, pero no se pudo notificar a Supabase: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
        setSocialAccount(null);
        clearSocialLists();
        if (document.getElementById("tab-administracion").classList.contains("active")) {
            switchTab("amigos", document.querySelector('.nav-btn[data-tab="amigos"]'));
        }
    }
}

function renderSuggestionFeed() {
    const list = document.getElementById("suggestion-list");
    if (!list) return;
    list.replaceChildren();
    const category = document.getElementById("suggestion-category-filter").value;
    const visibleSuggestions = suggestionItems.filter(item => category === "all" || item.category === category);
    if (!visibleSuggestions.length) {
        const empty = document.createElement("p");
        empty.className = "helper-text";
        empty.textContent = socialUser
            ? "Todavía no hay ideas en esta categoría. ¡Sé la primera persona en proponer una!"
            : "Inicia sesión en Amigos para ver las sugerencias aprobadas.";
        list.appendChild(empty);
        return;
    }

    visibleSuggestions.forEach(item => {
        const card = document.createElement("article");
        card.className = "suggestion-card";

        const header = document.createElement("div");
        header.className = "suggestion-card-header";
        const meta = document.createElement("div");
        meta.className = "suggestion-card-meta";
        const categoryLabel = document.createElement("span");
        categoryLabel.className = "suggestion-category";
        categoryLabel.textContent = suggestionCategoryNames[item.category] || suggestionCategoryNames.other;
        const author = document.createElement("span");
        author.textContent = `@${item.author_username || "jugador"}`;
        meta.append(categoryLabel, author);
        header.appendChild(meta);
        if (item.status !== "approved") {
            const pending = document.createElement("span");
            pending.className = `suggestion-pending${item.status === "rejected" ? " rejected" : ""}`;
            pending.textContent = item.status === "pending" ? "Pendiente de revisión" : "No aprobada";
            header.appendChild(pending);
        }

        const title = document.createElement("h5");
        title.textContent = item.title;
        const details = document.createElement("p");
        details.textContent = item.details;
        const footer = document.createElement("div");
        footer.className = "suggestion-card-footer";
        const date = document.createElement("small");
        const createdAt = new Date(item.created_at);
        date.className = "helper-text";
        date.textContent = Number.isNaN(createdAt.getTime()) ? "" : createdAt.toLocaleDateString();
        const vote = document.createElement("button");
        vote.type = "button";
        vote.className = `secondary-btn suggestion-vote-btn${item.has_voted ? " voted" : ""}`;
        vote.textContent = item.has_voted ? `✓ Apoyando · ${item.vote_count}` : `▲ Apoyar · ${item.vote_count}`;
        const canVote = socialUser && item.status === "approved" && item.author_id !== socialUser.id;
        vote.disabled = !canVote;
        vote.title = item.status !== "approved"
            ? "Solo se pueden votar ideas aprobadas"
            : item.author_id === (socialUser && socialUser.id)
                ? "No puedes votar tu propia idea"
                : "";
        if (canVote) vote.addEventListener("click", () => voteCommunitySuggestion(item.id));
        footer.append(date, vote);
        card.append(header, title, details, footer);
        list.appendChild(card);
    });
}

async function refreshSuggestionBoard() {
    const status = document.getElementById("suggestion-status");
    if (!socialUser || !window.pywebview || !window.pywebview.api) {
        suggestionItems = [];
        renderSuggestionFeed();
        status.textContent = "Inicia sesión en Amigos para ver, enviar y votar sugerencias.";
        document.getElementById("suggestion-submit-btn").disabled = true;
        return;
    }

    status.textContent = "Cargando ideas de la comunidad...";
    try {
        const suggestions = await window.pywebview.api.social_get_suggestions();
        if (!Array.isArray(suggestions)) throw new Error("La respuesta de Supabase no tiene el formato esperado.");
        suggestionItems = suggestions;
        renderSuggestionFeed();
        status.textContent = `${suggestions.length} idea(s) disponibles. Las propuestas nuevas requieren aprobación.`;
    } catch (error) {
        suggestionItems = [];
        renderSuggestionFeed();
        status.textContent = `No se pudieron cargar las ideas: ${error instanceof Error ? error.message : String(error)}`;
    }
}

async function submitCommunitySuggestion() {
    const titleInput = document.getElementById("suggestion-title");
    const detailsInput = document.getElementById("suggestion-details");
    const formStatus = document.getElementById("suggestion-form-status");
    const title = titleInput.value.trim();
    const details = detailsInput.value.trim();
    const category = document.getElementById("suggestion-category").value;
    const submitButton = document.getElementById("suggestion-submit-btn");
    if (!socialUser) {
        formStatus.textContent = "Inicia sesión en Amigos antes de enviar una idea.";
        return;
    }
    if (title.length < 5 || title.length > 80) {
        formStatus.textContent = "El título debe tener entre 5 y 80 caracteres.";
        return;
    }
    if (details.length < 10 || details.length > 500) {
        formStatus.textContent = "Describe la idea con entre 10 y 500 caracteres.";
        return;
    }

    submitButton.disabled = true;
    formStatus.textContent = "Enviando para revisión...";
    try {
        const result = await window.pywebview.api.social_submit_suggestion(title, details, category);
        if (!result.ok) {
            formStatus.textContent = result.msg || "La idea fue bloqueada por las reglas de la comunidad.";
            document.getElementById("suggestion-status").textContent = result.blocked
                ? "El intento quedó registrado para revisión manual."
                : formStatus.textContent;
            return;
        }
        titleInput.value = "";
        detailsInput.value = "";
        formStatus.textContent = result.msg;
        await refreshSuggestionBoard();
    } catch (error) {
        formStatus.textContent = `No se pudo enviar la idea: ${error instanceof Error ? error.message : String(error)}`;
    } finally {
        submitButton.disabled = !socialUser;
    }
}

async function voteCommunitySuggestion(suggestionId) {
    if (!socialUser) return;
    try {
        const result = await window.pywebview.api.social_vote_suggestion(suggestionId);
        await refreshSuggestionBoard();
        document.getElementById("suggestion-status").textContent =
            result.voted ? "Apoyaste esta idea. ¡Gracias por participar!" : "Quitaste tu voto de esta idea.";
    } catch (error) {
        document.getElementById("suggestion-status").textContent =
            `No se pudo registrar tu voto: ${error instanceof Error ? error.message : String(error)}`;
    }
}

async function loadSuggestionMods() {
    const grid = document.getElementById("suggestion-mods-grid");
    const status = document.getElementById("suggestion-mod-status");
    if (!window.pywebview || !window.pywebview.api) {
        status.textContent = "La conexión con el launcher aún no está lista.";
        return;
    }
    status.textContent = "Buscando mods populares en Modrinth...";
    grid.replaceChildren();
    try {
        const mods = await window.pywebview.api.search_modrinth("", "mod");
        if (!Array.isArray(mods) || !mods.length) {
            status.textContent = "No hay recomendaciones disponibles ahora. Inténtalo de nuevo más tarde.";
            return;
        }
        status.textContent = "Recomendaciones de Modrinth; comprueba versión y compatibilidad antes de instalar.";
        mods.slice(0, 4).forEach(mod => {
            const card = document.createElement("article");
            card.className = "mod-card";
            const header = document.createElement("div");
            header.className = "mod-header";
            if (typeof mod.icon_url === "string" && mod.icon_url.startsWith("https://")) {
                const image = document.createElement("img");
                image.src = mod.icon_url;
                image.alt = "";
                image.loading = "lazy";
                header.appendChild(image);
            }
            const name = document.createElement("h4");
            name.textContent = mod.title || "Mod de Modrinth";
            header.appendChild(name);
            const description = document.createElement("p");
            description.className = "mod-desc";
            description.textContent = mod.description || "Sin descripción.";
            const install = document.createElement("button");
            install.type = "button";
            install.className = "install-btn";
            install.textContent = "Instalar";
            install.addEventListener("click", async () => {
                install.disabled = true;
                try {
                    const message = await window.pywebview.api.install_mod(mod.project_id, mod.title || "Mod");
                    status.textContent = message;
                    await loadLibrary();
                } catch (error) {
                    status.textContent = `No se pudo instalar: ${error instanceof Error ? error.message : String(error)}`;
                } finally {
                    install.disabled = false;
                }
            });
            card.append(header, description, install);
            grid.appendChild(card);
        });
    } catch (error) {
        status.textContent = `No se pudieron buscar mods: ${error instanceof Error ? error.message : String(error)}`;
    }
}

function clearSocialLists() {
    ["friend-requests-incoming", "friend-requests-outgoing", "social-friends-list"].forEach(id => {
        document.getElementById(id).replaceChildren();
    });
    socialFriendData = null;
    document.getElementById("social-friend-count").textContent = "";
    document.getElementById("social-friend-note").value = "";
    document.getElementById("social-friend-note").disabled = true;
    document.getElementById("social-friend-note-save").disabled = true;
}

function stopSocialPolling() {
    [socialPresenceTimer, socialRefreshTimer, socialChatTimer].forEach(timer => {
        if (timer) clearInterval(timer);
    });
    socialPresenceTimer = null;
    socialRefreshTimer = null;
    socialChatTimer = null;
}

function startSocialPolling() {
    stopSocialPolling();
    const api = window.pywebview.api;
    socialPresenceTimer = setInterval(async () => {
        try {
            await api.social_update_presence();
        } catch (error) {
            setSocialStatus(`Se perdió la actualización de presencia: ${error instanceof Error ? error.message : String(error)}`);
        }
    }, 25000);
    socialRefreshTimer = setInterval(() => refreshSocialData(), 15000);
    socialChatTimer = setInterval(() => refreshSocialChat(), 5000);
    api.social_update_presence().catch(error => {
        setSocialStatus(`No se pudo actualizar la presencia: ${error instanceof Error ? error.message : String(error)}`);
    });
}

function socialProfileStatus(profile) {
    const seen = Date.parse(profile && profile.last_seen_at);
    const age = Date.now() - seen;
    return Number.isFinite(seen) && age >= -30000 && age < 90000 ? "En línea" : "Desconectado";
}

function makeSocialRow(profile, subtitle) {
    const row = document.createElement("article");
    row.className = "social-person-row";
    const info = document.createElement("div");
    info.className = "social-person-info";
    const name = document.createElement("strong");
    name.textContent = profile ? (profile.display_name || profile.username) : "Perfil no disponible";
    const detail = document.createElement("small");
    detail.textContent = profile ? `@${profile.username} · ${subtitle}` : subtitle;
    info.append(name, detail);
    row.appendChild(info);
    return { row, info };
}

function renderSocialLists(data) {
    const incoming = document.getElementById("friend-requests-incoming");
    const outgoing = document.getElementById("friend-requests-outgoing");
    incoming.replaceChildren();
    outgoing.replaceChildren();
    socialFriendData = data;

    const addEmpty = (container, text) => {
        const empty = document.createElement("p");
        empty.className = "helper-text";
        empty.textContent = text;
        container.appendChild(empty);
    };

    if (!data.incoming.length) addEmpty(incoming, "No tienes solicitudes pendientes.");
    data.incoming.forEach(request => {
        const item = makeSocialRow(request.profile, "quiere agregarte");
        const actions = document.createElement("div");
        actions.className = "social-person-actions";
        [
            { label: "Aceptar", accept: true, className: "install-btn" },
            { label: "Rechazar", accept: false, className: "secondary-btn" },
        ].forEach(action => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = action.className;
            button.textContent = action.label;
            button.addEventListener("click", () => respondSocialRequest(request.id, action.accept));
            actions.appendChild(button);
        });
        item.row.appendChild(actions);
        incoming.appendChild(item.row);
    });

    if (!data.outgoing.length) addEmpty(outgoing, "No has enviado solicitudes.");
    data.outgoing.forEach(request => {
        const item = makeSocialRow(request.profile, "solicitud enviada");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "secondary-btn";
        button.textContent = "Cancelar";
        button.addEventListener("click", () => cancelSocialRequest(request.id));
        item.row.appendChild(button);
        outgoing.appendChild(item.row);
    });

    renderSocialFriends();
}

function renderSocialFriends() {
    const friends = document.getElementById("social-friends-list");
    const friendRows = socialFriendData ? socialFriendData.friends : [];
    const query = document.getElementById("social-friend-search").value.trim().toLocaleLowerCase();
    const filter = document.getElementById("social-friend-filter").value;
    const onlineFriends = friendRows.filter(friend => socialProfileStatus(friend.profile) === "En línea");
    const filteredFriends = friendRows.filter(friend => {
        const profile = friend.profile || {};
        const note = socialFriendNotes[friend.id] || "";
        const matchesQuery = !query || [profile.username, profile.display_name, note]
            .some(value => typeof value === "string" && value.toLocaleLowerCase().includes(query));
        const matchesFilter = filter === "all"
            || (filter === "online" && socialProfileStatus(profile) === "En línea")
            || (filter === "circle" && socialFriendFavorites.has(friend.id));
        return matchesQuery && matchesFilter;
    }).sort((left, right) => {
        const favoriteOrder = Number(socialFriendFavorites.has(right.id)) - Number(socialFriendFavorites.has(left.id));
        if (favoriteOrder) return favoriteOrder;
        const onlineOrder = Number(socialProfileStatus(right.profile) === "En línea") - Number(socialProfileStatus(left.profile) === "En línea");
        if (onlineOrder) return onlineOrder;
        const leftName = left.profile ? (left.profile.display_name || left.profile.username) : "";
        const rightName = right.profile ? (right.profile.display_name || right.profile.username) : "";
        return leftName.localeCompare(rightName);
    });

    document.getElementById("social-friend-count").textContent =
        `${filteredFriends.length} visibles · ${onlineFriends.length} en línea · ${socialFriendFavorites.size} cercanos`;
    friends.replaceChildren();
    if (!filteredFriends.length) {
        const empty = document.createElement("p");
        empty.className = "helper-text";
        empty.textContent = friendRows.length
            ? "No hay amigos que coincidan con ese filtro."
            : "Tus amigos aparecerán aquí cuando acepten la solicitud.";
        friends.appendChild(empty);
        return;
    }

    filteredFriends.forEach(friend => {
        const profile = friend.profile;
        const isFavorite = socialFriendFavorites.has(friend.id);
        const status = socialProfileStatus(profile);
        const item = makeSocialRow(profile, status);
        item.row.classList.add("social-friend-card");

        const main = document.createElement("div");
        main.className = "social-friend-main";
        const actions = document.createElement("div");
        actions.className = "social-person-actions";

        const favoriteButton = document.createElement("button");
        favoriteButton.type = "button";
        favoriteButton.className = `secondary-btn social-favorite-btn${isFavorite ? " active" : ""}`;
        favoriteButton.textContent = isFavorite ? "★" : "☆";
        favoriteButton.title = isFavorite ? "Quitar del círculo cercano" : "Fijar en el círculo cercano";
        favoriteButton.setAttribute("aria-label", favoriteButton.title);
        favoriteButton.addEventListener("click", () => toggleSocialFavorite(friend.id));

        const chatButton = document.createElement("button");
        chatButton.type = "button";
        chatButton.className = "mini-play-btn";
        chatButton.textContent = "Chat";
        chatButton.disabled = !profile;
        chatButton.addEventListener("click", () => openSocialChat(profile));
        actions.append(favoriteButton, chatButton);

        main.append(item.info, actions);
        item.row.replaceChildren(main);
        if (socialFriendNotes[friend.id]) {
            const notePreview = document.createElement("small");
            notePreview.className = "social-note-preview";
            notePreview.textContent = `✎ ${socialFriendNotes[friend.id]}`;
            item.row.appendChild(notePreview);
        }
        friends.appendChild(item.row);
    });
}

async function saveSocialFriendPreferences() {
    try {
        if (!socialUser) throw new Error("Inicia sesión para guardar tus preferencias.");
        const savedConfig = await window.pywebview.api.get_config();
        const currentPreferences = savedConfig.social_friend_preferences;
        const allPreferences = currentPreferences && typeof currentPreferences === "object" && !Array.isArray(currentPreferences)
            ? { ...currentPreferences }
            : {};
        allPreferences[socialUser.id] = {
            favorites: Array.from(socialFriendFavorites),
            notes: { ...socialFriendNotes },
        };
        await window.pywebview.api.save_config({ social_friend_preferences: allPreferences });
        setSocialStatus("Tus recuerdos privados se guardaron en este equipo para tu cuenta.");
        return true;
    } catch (error) {
        setSocialStatus(`No se pudieron guardar tus preferencias: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
}

async function toggleSocialFavorite(friendId) {
    const wasFavorite = socialFriendFavorites.has(friendId);
    if (wasFavorite) socialFriendFavorites.delete(friendId);
    else socialFriendFavorites.add(friendId);
    renderSocialFriends();
    if (!await saveSocialFriendPreferences()) {
        if (wasFavorite) socialFriendFavorites.add(friendId);
        else socialFriendFavorites.delete(friendId);
        renderSocialFriends();
    }
}

async function refreshSocialData() {
    if (!socialUser || !window.pywebview || !window.pywebview.api) return;
    try {
        const data = await window.pywebview.api.social_get_friend_data();
        renderSocialLists(data);
        setSocialStatus("Amigos actualizado.");
    } catch (error) {
        setSocialStatus(`No se pudo actualizar Amigos: ${error instanceof Error ? error.message : String(error)}`);
    }
}

async function sendFriendRequest() {
    const input = document.getElementById("friend-username-input");
    try {
        const result = await window.pywebview.api.social_send_friend_request(input.value);
        input.value = "";
        setSocialStatus(result.msg);
        await refreshSocialData();
    } catch (error) {
        setSocialStatus(`No se pudo enviar la solicitud: ${error instanceof Error ? error.message : String(error)}`);
    }
}

async function respondSocialRequest(requestId, accept) {
    try {
        await window.pywebview.api.social_respond_to_request(requestId, accept);
        setSocialStatus(accept ? "Solicitud aceptada." : "Solicitud rechazada.");
        await refreshSocialData();
    } catch (error) {
        setSocialStatus(`No se pudo responder: ${error instanceof Error ? error.message : String(error)}`);
    }
}

async function cancelSocialRequest(requestId) {
    try {
        await window.pywebview.api.social_cancel_friend_request(requestId);
        setSocialStatus("Solicitud cancelada.");
        await refreshSocialData();
    } catch (error) {
        setSocialStatus(`No se pudo cancelar: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function openSocialChat(friend) {
    if (!friend) return;
    selectedSocialFriend = friend;
    document.getElementById("social-chat-title").textContent = `Chat con ${friend.display_name || friend.username}`;
    document.getElementById("social-friend-note").value = socialFriendNotes[friend.id] || "";
    document.getElementById("social-friend-note").disabled = false;
    document.getElementById("social-friend-note-save").disabled = false;
    refreshSocialChat();
}

async function saveSocialFriendNote() {
    if (!selectedSocialFriend) {
        setSocialStatus("Abre el chat de un amigo para guardar una nota privada.");
        return;
    }
    const noteInput = document.getElementById("social-friend-note");
    const previousNote = socialFriendNotes[selectedSocialFriend.id];
    const note = noteInput.value.trim();
    if (note) socialFriendNotes[selectedSocialFriend.id] = note;
    else delete socialFriendNotes[selectedSocialFriend.id];
    if (await saveSocialFriendPreferences()) {
        renderSocialFriends();
        return;
    }
    if (previousNote) socialFriendNotes[selectedSocialFriend.id] = previousNote;
    else delete socialFriendNotes[selectedSocialFriend.id];
    noteInput.value = previousNote || "";
}

async function refreshSocialChat() {
    if (!socialUser || !selectedSocialFriend || !window.pywebview || !window.pywebview.api) return;
    try {
        const messages = await window.pywebview.api.social_get_messages(selectedSocialFriend.id);
        const list = document.getElementById("social-chat-messages");
        const previousHeight = list.scrollHeight;
        list.replaceChildren();
        if (!messages.length) {
            const empty = document.createElement("p");
            empty.className = "social-chat-empty";
            empty.textContent = "Todavía no hay mensajes. Saluda a tu amigo.";
            list.appendChild(empty);
        } else {
            messages.forEach(message => {
                const bubble = document.createElement("article");
                bubble.className = `social-chat-message${message.sender_id === socialUser.id ? " own" : ""}`;
                const body = document.createElement("span");
                body.textContent = message.body;
                const time = document.createElement("small");
                const sentAt = new Date(message.created_at);
                time.textContent = Number.isNaN(sentAt.getTime()) ? "" : sentAt.toLocaleString();
                bubble.append(body, time);
                list.appendChild(bubble);
            });
        }
        if (list.scrollHeight !== previousHeight) list.scrollTop = list.scrollHeight;
    } catch (error) {
        setSocialStatus(`No se pudo cargar el chat: ${error instanceof Error ? error.message : String(error)}`);
    }
}

async function sendSocialMessage() {
    const input = document.getElementById("social-chat-input");
    if (!selectedSocialFriend) {
        setSocialStatus("Selecciona un amigo antes de enviar un mensaje.");
        return;
    }
    try {
        const result = await window.pywebview.api.social_send_message(selectedSocialFriend.id, input.value);
        if (result && result.blocked) {
            setSocialStatus(result.msg || "El mensaje fue bloqueado y enviado a revisión manual.");
            return;
        }
        input.value = "";
        await refreshSocialChat();
    } catch (error) {
        setSocialStatus(`No se pudo enviar el mensaje: ${error instanceof Error ? error.message : String(error)}`);
    }
}

// --- PERFIL Y SKINS ---
function updateProfileUI() {
    const nick = document.getElementById("username").value.trim() || "Jugador123";
    const mode = document.getElementById("account-mode").value;
    document.getElementById("sidebar-nick").innerText = nick;
    document.getElementById("home-skin-name").innerText = nick;

    const badge = document.getElementById("sidebar-badge");
    if (mode === "premium") {
        badge.innerText = "Premium";
        badge.className = "badge-premium";
    } else {
        badge.innerText = "No-Premium";
        badge.className = "badge-offline";
    }

    document.getElementById("sidebar-avatar").src = `https://mc-heads.net/avatar/${encodeURIComponent(nick)}/40`;
    const skinPreview = savedSkinPreviewUrl || savedSkinDataUrl;
    document.getElementById("home-skin-body").src = skinPreview || `https://mc-heads.net/body/${encodeURIComponent(nick)}/90`;
    document.getElementById("studio-skin-body").src = skinPreview || `https://mc-heads.net/body/${encodeURIComponent(nick)}/150`;
}

async function uploadLocalSkin() {
    const nick = document.getElementById("username").value.trim() || "Jugador123";
    const feedback = document.getElementById("skin-feedback");
    try {
        const res = await window.pywebview.api.select_skin_file(nick);
        feedback.textContent = res.msg;
        if (res.ok && res.data_url) {
            savedSkinDataUrl = res.data_url;
            savedSkinPreviewUrl = "";
            updateProfileUI();
        }
    } catch (error) {
        feedback.textContent = `No se pudo guardar la skin: ${error instanceof Error ? error.message : String(error)}`;
    }
}

async function clonePlayerSkin() {
    const target = document.getElementById("clone-nick-input").value.trim();
    const currentUser = document.getElementById("username").value.trim() || "Jugador123";
    const feedback = document.getElementById("skin-feedback");
    feedback.textContent = "Buscando skin...";

    try {
        const res = await window.pywebview.api.save_skin_from_nick(target, currentUser);
        feedback.textContent = res.msg;
        if (res.ok && res.data_url) {
            savedSkinDataUrl = res.data_url;
            savedSkinPreviewUrl = res.preview_url || "";
            updateProfileUI();
        }
    } catch (error) {
        feedback.textContent = `No se pudo obtener la skin: ${error instanceof Error ? error.message : String(error)}`;
    }
}

// --- BARRA DE DESCARGA Y LANZAMIENTO ---
ramSlider.oninput = async () => {
    document.getElementById("ram-val").innerText = ramSlider.value;
    if (window.pywebview && window.pywebview.api) {
        await window.pywebview.api.save_config({ ram: Number(ramSlider.value) });
    }
};

mcVersionSelect.onchange = async (e) => {
    if (window.pywebview && window.pywebview.api) {
        await window.pywebview.api.save_config({ version: e.target.value });
    }
};

mcLoaderSelect.onchange = async () => {
    const loaderName = mcLoaderSelect.options[mcLoaderSelect.selectedIndex].text;
    document.getElementById("loader-help").textContent =
        mcLoaderSelect.value === "vanilla"
            ? "Se iniciará Minecraft sin cargador de mods."
            : `${loaderName} se instalará automáticamente la primera vez que inicies esta versión.`;
    if (window.pywebview && window.pywebview.api) {
        await window.pywebview.api.save_config({ loader: mcLoaderSelect.value });
    }
};

function updateDownloadBar(statusText, percent) {
    const box = document.getElementById("download-box");
    box.classList.remove("hidden");
    document.getElementById("download-status").innerText = statusText;
    document.getElementById("download-percent").innerText = `${percent}%`;
    document.getElementById("progress-fill").style.width = `${percent}%`;
}

function finishDownloadBar() {
    document.getElementById("play-btn").disabled = false;
    document.getElementById("status-text").innerText = "¡Juego iniciado en ventana externa!";
    setTimeout(() => {
        document.getElementById("download-box").classList.add("hidden");
    }, 3500);
}

function failDownloadBar(errorMsg) {
    document.getElementById("play-btn").disabled = false;
    document.getElementById("status-text").innerText = errorMsg;
    document.getElementById("download-box").classList.add("hidden");
}

async function startGame(serverIp = "") {
    const user = document.getElementById("username").value.trim() || "Jugador123";
    const version = mcVersionSelect.value;
    const loader = mcLoaderSelect.value;
    const ram = Number(ramSlider.value);
    const mode = document.getElementById("account-mode").value;

    await window.pywebview.api.save_config({
        username: user,
        account_mode: mode,
        logged_in: true,
        version: version,
        loader: loader,
        ram: ram,
    });
    renderSessionStatus(true, user, mode);

    document.getElementById("play-btn").disabled = true;
    const loaderLabel = mcLoaderSelect.options[mcLoaderSelect.selectedIndex].text;
    updateDownloadBar(`Preparando Minecraft ${version} · ${loaderLabel}...`, 2);
    document.getElementById("status-text").innerText = "Descargando archivos necesarios...";
    try {
        const result = await window.pywebview.api.launch_game(user, version, ram, serverIp, loader);
        if (result && typeof result === "object" && result.ok === false) {
            failDownloadBar(result.msg || "No se pudo iniciar Minecraft.");
        }
    } catch (error) {
        failDownloadBar(`No se pudo iniciar Minecraft: ${error instanceof Error ? error.message : String(error)}`);
    }
}

async function openOfficialGame(game) {
    try {
        const result = await window.pywebview.api.open_official_game(game);
        document.getElementById("status-text").textContent =
            result && result.msg ? result.msg : "Abriendo la página oficial...";
    } catch (error) {
        document.getElementById("status-text").textContent =
            `No se pudo abrir la página oficial: ${error instanceof Error ? error.message : String(error)}`;
    }
}

// --- MODRINTH ---
function renderModCards(mods, containerId) {
    const grid = document.getElementById(containerId);
    grid.innerHTML = "";
    if (!mods || mods.length === 0) {
        grid.innerHTML = "<p class='helper-text'>No se encontraron resultados.</p>";
        return;
    }
    mods.forEach(mod => {
        const card = document.createElement("div");
        card.className = "mod-card";
        const header = document.createElement("div");
        header.className = "mod-header";
        const icon = document.createElement("img");
        icon.alt = "";
        if (typeof mod.icon_url === "string" && mod.icon_url.startsWith("https://")) {
            icon.src = mod.icon_url;
        }
        const title = document.createElement("h4");
        title.textContent = mod.title || "Mod sin nombre";
        header.append(icon, title);
        const description = document.createElement("p");
        description.className = "mod-desc";
        description.textContent = mod.description || "Sin descripción.";
        const installButton = document.createElement("button");
        installButton.type = "button";
        installButton.className = "install-btn";
        installButton.textContent = "Instalar con 1 Click";
        installButton.addEventListener("click", () => downloadMod(mod.project_id, mod.title || "Mod"));
        card.append(header, description, installButton);
        grid.appendChild(card);
    });
}

async function loadHomeMods() {
    const mods = await window.pywebview.api.search_modrinth("", "mod");
    renderModCards(mods.slice(0, 4), "home-mods-grid");
}

async function searchMods() {
    const query = document.getElementById("mod-search").value;
    const pType = document.getElementById("modrinth-type").value;
    const grid = document.getElementById("mods-grid");
    grid.innerHTML = "<p class='helper-text'>Buscando en Modrinth...</p>";
    const mods = await window.pywebview.api.search_modrinth(query, pType);
    renderModCards(mods, "mods-grid");
}

async function downloadMod(projectId, title) {
    const loader = mcLoaderSelect.value;
    if (loader === "vanilla") {
        document.getElementById("status-text").innerText = "Elige Fabric, Forge, NeoForge o Quilt antes de instalar mods.";
        return;
    }
    document.getElementById("status-text").innerText = `Descargando ${title}...`;
    const msg = await window.pywebview.api.install_mod(projectId, title, mcVersionSelect.value, loader);
    document.getElementById("status-text").innerText = msg;
    await loadLibrary();
}

// --- BIBLIOTECA E INSTANCIAS ---
async function loadLibrary() {
    const listEl = document.getElementById("library-list");
    const items = await window.pywebview.api.get_library_mods();
    listEl.innerHTML = "";
    if (!items || items.length === 0) {
        listEl.innerHTML = "<p class='helper-text'>No hay mods en /minecraft_data/mods todavía.</p>";
        return;
    }
    items.forEach(item => {
        const row = document.createElement("div");
        row.className = "list-item";
        row.innerHTML = `
            <div>
                <strong>${item.filename}</strong>
                <small>${item.size_kb} KB · ${item.enabled ? "Activo" : "Desactivado"}</small>
            </div>
            <button type="button" class="secondary-btn" onclick="toggleModState('${item.filename.replace(/'/g, "\\'")}')">
                ${item.enabled ? "Desactivar" : "Activar"}
            </button>
        `;
        listEl.appendChild(row);
    });
}

async function toggleModState(filename) {
    await window.pywebview.api.toggle_mod(filename);
    await loadLibrary();
}

async function loadInstances() {
    const listEl = document.getElementById("instances-list");
    const api = window.pywebview && window.pywebview.api;
    if (!api) return;
    try {
        const items = await api.get_instances();
        if (!Array.isArray(items)) throw new Error("La API devolvió una lista no válida.");
        savedInstances = items;
        renderInstances();
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        listEl.textContent = `No se pudieron cargar las instancias: ${detail}`;
    }
}

function renderInstances() {
    const listEl = document.getElementById("instances-list");
    if (!listEl) return;
    const query = document.getElementById("instance-search").value.trim().toLocaleLowerCase();
    const loaderFilter = document.getElementById("instance-loader-filter").value;
    const sortOrder = document.getElementById("instance-sort").value;
    const filteredInstances = savedInstances.filter(inst => {
        if (!inst || typeof inst !== "object") return false;
        const name = String(inst.name || "").toLocaleLowerCase();
        const version = String(inst.version || "").toLocaleLowerCase();
        const loader = String(inst.loader || "vanilla").toLocaleLowerCase();
        return (!query || name.includes(query) || version.includes(query))
            && (loaderFilter === "all" || loader === loaderFilter);
    });

    if (sortOrder === "name") {
        filteredInstances.sort((left, right) =>
            String(left.name || "").localeCompare(String(right.name || ""), "es", { sensitivity: "base" })
        );
    } else if (sortOrder === "version") {
        filteredInstances.sort((left, right) =>
            String(left.version || "").localeCompare(String(right.version || ""), undefined, { numeric: true })
        );
    }

    listEl.textContent = "";
    if (filteredInstances.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "helper-text";
        emptyMessage.textContent = savedInstances.length
            ? "No hay perfiles que coincidan con esos filtros."
            : "Aún no has creado instancias.";
        listEl.appendChild(emptyMessage);
        return;
    }

    filteredInstances.forEach(inst => {
        const row = document.createElement("div");
        row.className = "list-item";
        const details = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = String(inst.name || "Perfil sin nombre");
        const summary = document.createElement("small");
        const version = String(inst.version || "desconocida");
        const loader = String(inst.loader || "vanilla");
        const ram = Number(inst.ram);
        summary.textContent = `Minecraft ${version} · ${loader} · ${Number.isFinite(ram) ? ram : "?"} GB RAM`;
        details.append(name, summary);

        const loadButton = document.createElement("button");
        loadButton.type = "button";
        loadButton.className = "install-btn";
        loadButton.textContent = "Cargar en Inicio";
        loadButton.disabled = !Number.isFinite(ram) || !inst.version;
        loadButton.addEventListener("click", () => selectInstance(version, ram, loader));
        row.append(details, loadButton);
        listEl.appendChild(row);
    });
}

function applyServerPreset(presetName) {
    const presets = {
        survival: {
            gamemode: "survival", difficulty: "normal", players: 20,
            spawn: 16, view: 10, simulation: 10, pvp: "true",
            nether: "true", flight: "false", motd: "Servidor Survival",
        },
        creative: {
            gamemode: "creative", difficulty: "peaceful", players: 20,
            spawn: 0, view: 10, simulation: 8, pvp: "false",
            nether: "true", flight: "true", motd: "Mundo creativo",
        },
        peaceful: {
            gamemode: "survival", difficulty: "peaceful", players: 10,
            spawn: 0, view: 8, simulation: 6, pvp: "false",
            nether: "true", flight: "false", motd: "Exploración pacífica",
        },
        pvp: {
            gamemode: "survival", difficulty: "hard", players: 16,
            spawn: 0, view: 8, simulation: 6, pvp: "true",
            nether: "true", flight: "false", motd: "Arena PvP",
        },
    };
    if (!Object.prototype.hasOwnProperty.call(presets, presetName)) return;
    const preset = presets[presetName];
    document.getElementById("server-gamemode").value = preset.gamemode;
    document.getElementById("server-difficulty").value = preset.difficulty;
    document.getElementById("server-max-players").value = preset.players;
    document.getElementById("server-spawn-protection").value = preset.spawn;
    document.getElementById("server-view-distance").value = preset.view;
    document.getElementById("server-simulation-distance").value = preset.simulation;
    document.getElementById("server-pvp").value = preset.pvp;
    document.getElementById("server-allow-nether").value = preset.nether;
    document.getElementById("server-allow-flight").value = preset.flight;
    document.getElementById("server-motd").value = preset.motd;
    document.getElementById("create-srv-status").textContent =
        `Plantilla ${document.querySelector(`#server-preset option[value="${presetName}"]`).textContent} aplicada. Puedes ajustar cada opción antes de crear el servidor.`;
}

async function selectInstance(version, ram, loader = "vanilla") {
    mcVersionSelect.value = version;
    mcLoaderSelect.value = loader;
    mcLoaderSelect.dispatchEvent(new Event("change"));
    ramSlider.value = ram;
    document.getElementById("ram-val").innerText = ram;
    if (window.pywebview && window.pywebview.api) {
        await window.pywebview.api.save_config({ version: version, loader: loader, ram: Number(ram) });
    }
    switchTab("inicio", document.querySelector('[data-tab="inicio"]'));
    document.getElementById("status-text").innerText = `Instancia ${version} (${ram}GB) lista.`;
}

async function addInstance() {
    const name = document.getElementById("inst-name").value.trim();
    const version = instVersionSelect.value;
    const loader = instLoaderSelect.value;
    const ram = Number(document.getElementById("inst-ram").value);
    const status = document.getElementById("instance-status");
    const api = window.pywebview && window.pywebview.api;
    if (!api) {
        status.textContent = "La API del launcher no está lista.";
        return;
    }
    if (name.length > 40) {
        status.textContent = "El nombre del perfil no puede superar 40 caracteres.";
        document.getElementById("inst-name").focus();
        return;
    }
    if (!Number.isInteger(ram) || ram < 2 || ram > 16) {
        status.textContent = "La memoria del perfil debe ser un número entero entre 2 y 16 GB.";
        document.getElementById("inst-ram").focus();
        return;
    }
    try {
        await api.create_instance(name, version, ram, loader);
        document.getElementById("inst-name").value = "";
        status.textContent = "Perfil guardado.";
        await loadInstances();
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        status.textContent = `No se pudo crear el perfil: ${detail}`;
    }
}

async function createServerInPc() {
    const name = document.getElementById("new-srv-name").value.trim() || "ServidorLocal";
    const ram = Number(document.getElementById("new-srv-ram").value);
    const onlineMode = document.getElementById("new-srv-online").value === "true";
    const version = serverVersionSelect.value || mcVersionSelect.value;
    const serverType = document.getElementById("new-srv-type").value;
    const port = Number(document.getElementById("new-srv-port").value);
    const accessMode = document.getElementById("new-srv-access").value;
    const publicAddress = document.getElementById("new-srv-public-address").value.trim();
    const duckdnsDomain = document.getElementById("new-srv-duckdns-domain").value.trim();
    const tokenInput = document.getElementById("new-srv-duckdns-token");
    const gameMode = document.getElementById("server-gamemode").value;
    const difficulty = document.getElementById("server-difficulty").value;
    const maxPlayers = Number(document.getElementById("server-max-players").value);
    const pvp = document.getElementById("server-pvp").value === "true";
    const allowFlight = document.getElementById("server-allow-flight").value === "true";
    const allowNether = document.getElementById("server-allow-nether").value === "true";
    const viewDistance = Number(document.getElementById("server-view-distance").value);
    const simulationDistance = Number(document.getElementById("server-simulation-distance").value);
    const spawnProtection = Number(document.getElementById("server-spawn-protection").value);
    const motd = document.getElementById("server-motd").value.trim();
    const statusEl = document.getElementById("create-srv-status");
    const createButton = document.getElementById("create-local-server-btn");
    const api = window.pywebview && window.pywebview.api;

    if (!api) {
        statusEl.textContent = "La API del launcher no está lista.";
        return;
    }
    if (!Number.isInteger(ram) || ram < 1 || ram > 64) {
        statusEl.textContent = "La RAM del servidor debe ser un número entero entre 1 y 64 GB.";
        document.getElementById("new-srv-ram").focus();
        return;
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        statusEl.textContent = "El puerto debe ser un número entero entre 1 y 65535.";
        document.getElementById("new-srv-port").focus();
        return;
    }
    const advancedFields = [
        { id: "server-max-players", value: maxPlayers, min: 1, max: 1000, label: "El máximo de jugadores" },
        { id: "server-view-distance", value: viewDistance, min: 2, max: 32, label: "La distancia de visión" },
        { id: "server-simulation-distance", value: simulationDistance, min: 2, max: 32, label: "La distancia de simulación" },
        { id: "server-spawn-protection", value: spawnProtection, min: 0, max: 1000, label: "La protección de aparición" },
    ];
    const invalidField = advancedFields.find(field =>
        !Number.isInteger(field.value) || field.value < field.min || field.value > field.max
    );
    if (invalidField) {
        statusEl.textContent = `${invalidField.label} debe estar entre ${invalidField.min} y ${invalidField.max}.`;
        document.getElementById(invalidField.id).focus();
        return;
    }

    createButton.disabled = true;
    statusEl.textContent = `Instalando ${serverType} para Minecraft ${version}. Esto puede tardar varios minutos...`;
    try {
        const result = await api.create_local_server(
            name,
            version,
            ram,
            serverType,
            "",
            onlineMode,
            port,
            accessMode,
            publicAddress,
            duckdnsDomain,
            tokenInput.value,
            gameMode,
            difficulty,
            maxPlayers,
            pvp,
            allowFlight,
            allowNether,
            viewDistance,
            simulationDistance,
            spawnProtection,
            motd
        );
        if (!result || typeof result.msg !== "string") {
            throw new Error("La API devolvió una respuesta no válida.");
        }
        statusEl.textContent = result.msg;
        if (result.ok) {
            const createdAddress = document.getElementById("created-server-address");
            const createdRow = document.getElementById("created-server-address-row");
            const copyCreatedButton = document.getElementById("copy-created-server-address-btn");
            createdAddress.value = result.address || "";
            createdRow.classList.toggle("hidden", !result.address);
            copyCreatedButton.disabled = !result.address;
            await refreshLocalServers();
        }
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        statusEl.textContent = `No se pudo crear el servidor: ${detail}`;
    } finally {
        tokenInput.value = "";
        createButton.disabled = false;
    }
}

function updateServerAccessFields() {
    const mode = document.getElementById("new-srv-access").value;
    document.getElementById("server-manual-fields").classList.toggle("hidden", mode !== "manual");
    document.getElementById("duckdns-fields").classList.toggle("hidden", mode !== "duckdns");
}

function formatServerAddress(host, port) {
    const formattedHost = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
    return `${formattedHost}:${port}`;
}

function updateServerAddressDisplays() {
    const portInput = document.getElementById("new-srv-port");
    const port = Number(portInput.value);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return;

    const localAddress = document.getElementById("local-server-address");
    localAddress.value = detectedLocalServerIp
        ? formatServerAddress(detectedLocalServerIp, port)
        : "";
    document.getElementById("copy-local-server-address-btn").disabled = !localAddress.value;

    const publicAddress = document.getElementById("public-server-address");
    publicAddress.value = detectedPublicServerIp
        ? formatServerAddress(detectedPublicServerIp, port)
        : "";
    document.getElementById("public-server-address-row").classList.toggle("hidden", !publicAddress.value);
    document.getElementById("copy-public-server-address-btn").disabled = !publicAddress.value;
}

async function loadLocalServerIp() {
    const display = document.getElementById("local-server-ip");
    const api = window.pywebview && window.pywebview.api;
    if (!api) {
        display.textContent = "IP local: API del launcher no disponible.";
        return;
    }

    try {
        const result = await api.get_local_server_ip();
        if (!result || !result.ok || !result.ip) {
            throw new Error(result && result.msg ? result.msg : "No se pudo detectar la IP local.");
        }
        detectedLocalServerIp = result.ip;
        updateServerAddressDisplays();
        display.textContent = `IP local detectada: ${result.ip}`;
        document.getElementById("server-address-status").textContent =
            "La dirección local solo funciona para jugadores conectados a tu misma red.";
    } catch (error) {
        detectedLocalServerIp = "";
        updateServerAddressDisplays();
        const detail = error instanceof Error ? error.message : String(error);
        display.textContent = `No se pudo detectar la IP local: ${detail}`;
    }
}

async function loadPublicServerIp() {
    const button = document.getElementById("show-public-ip-btn");
    const status = document.getElementById("server-address-status");
    const api = window.pywebview && window.pywebview.api;
    if (!api) {
        status.textContent = "La API del launcher no está lista.";
        return;
    }

    button.disabled = true;
    status.textContent = "Consultando la IP pública (no se guardará)...";
    try {
        const result = await api.get_public_server_ip();
        if (!result || !result.ok || !result.ip) {
            throw new Error(result && result.msg ? result.msg : "El servicio no devolvió una IP válida.");
        }
        detectedPublicServerIp = result.ip;
        updateServerAddressDisplays();
        status.textContent =
            `IP pública consultada: ${result.ip}. Para aceptar conexiones, configura el router y revisa si tu proveedor usa CGNAT.`;
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        status.textContent = `No se pudo consultar la IP pública: ${detail}`;
    } finally {
        button.disabled = false;
    }
}

async function copyServerAddress(kind) {
    const inputId = {
        local: "local-server-address",
        public: "public-server-address",
        created: "created-server-address",
    }[kind];
    const input = inputId ? document.getElementById(inputId) : null;
    if (!input || !input.value) {
        document.getElementById("server-address-status").textContent = "No hay una dirección disponible para copiar.";
        return;
    }
    await copyAddressToClipboard(input.value);
}

async function copyAddressToClipboard(address) {
    const status = document.getElementById("server-address-status");
    let clipboardError = null;
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(address);
            status.textContent = `Dirección copiada: ${address}`;
            return;
        }
    } catch (error) {
        clipboardError = error;
    }

    const temporaryInput = document.createElement("textarea");
    temporaryInput.value = address;
    temporaryInput.setAttribute("readonly", "");
    temporaryInput.style.position = "fixed";
    temporaryInput.style.opacity = "0";
    document.body.appendChild(temporaryInput);
    temporaryInput.select();
    let copied = false;
    let fallbackError = null;
    try {
        copied = document.execCommand("copy");
    } catch (error) {
        fallbackError = error;
    } finally {
        temporaryInput.remove();
    }
    if (copied) {
        status.textContent = `Dirección copiada: ${address}`;
    } else {
        const error = fallbackError || clipboardError;
        const detail = error instanceof Error
            ? error.message
            : "El portapapeles no está disponible.";
        status.textContent = `No se pudo copiar la dirección: ${detail}`;
    }
}

async function updateDuckDns() {
    const domainInput = document.getElementById("new-srv-duckdns-domain");
    const tokenInput = document.getElementById("new-srv-duckdns-token");
    const button = document.getElementById("update-duckdns-btn");
    const statusEl = document.getElementById("create-srv-status");
    const api = window.pywebview && window.pywebview.api;
    if (!api) {
        statusEl.textContent = "La API del launcher no está lista.";
        tokenInput.value = "";
        return;
    }

    button.disabled = true;
    statusEl.textContent = "Actualizando el dominio DuckDNS...";
    try {
        const result = await api.update_duckdns(domainInput.value.trim(), tokenInput.value);
        if (!result || typeof result.msg !== "string") {
            throw new Error("La API devolvió una respuesta no válida.");
        }
        statusEl.textContent = result.msg;
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        statusEl.textContent = `No se pudo actualizar DuckDNS: ${detail}`;
    } finally {
        tokenInput.value = "";
        button.disabled = false;
    }
}

async function refreshLocalServers() {
    const listEl = document.getElementById("local-servers-list");
    if (!listEl) return;

    const statusEl = document.getElementById("create-srv-status");
    const api = window.pywebview && window.pywebview.api;
    if (!api) {
        listEl.textContent = "La API del launcher no está lista.";
        return;
    }

    try {
        const servers = await api.list_local_servers();
        if (!Array.isArray(servers)) {
            throw new Error("La API devolvió una lista no válida.");
        }

        listEl.textContent = "";
        if (servers.length === 0) {
            const emptyMessage = document.createElement("p");
            emptyMessage.className = "helper-text";
            emptyMessage.textContent = "Aún no has creado servidores locales.";
            listEl.appendChild(emptyMessage);
            return;
        }

        servers.forEach(server => {
            const row = document.createElement("div");
            row.className = "server-item";

            const details = document.createElement("div");
            const name = document.createElement("strong");
            name.textContent = server.name;
            const status = document.createElement("small");
            status.textContent = server.ready
                ? (server.has_jar ? "server.jar listo" : "Archivos de inicio listos")
                : "Instalación incompleta";
            const address = document.createElement("small");
            address.textContent = `IP local: ${server.address || "no disponible"}`;
            const settings = document.createElement("small");
            settings.textContent =
                `${server.game_mode || "survival"} · ${server.difficulty || "normal"} · ${server.max_players || 20} jugadores`;
            details.append(name, status, address, settings);

            const actions = document.createElement("div");
            actions.className = "srv-row-actions";

            const copyAddressButton = document.createElement("button");
            copyAddressButton.type = "button";
            copyAddressButton.className = "secondary-btn copy-server-address-btn";
            copyAddressButton.textContent = "Copiar IP";
            copyAddressButton.disabled = !server.address;
            copyAddressButton.addEventListener("click", () => copyAddressToClipboard(server.address));

            const startButton = document.createElement("button");
            startButton.type = "button";
            startButton.className = "mini-play-btn";
            startButton.textContent = "Iniciar";
            startButton.addEventListener("click", () => launchLocalServer(server.name));

            const folderButton = document.createElement("button");
            folderButton.type = "button";
            folderButton.className = "secondary-btn";
            folderButton.textContent = "Carpeta";
            folderButton.addEventListener("click", () => openLocalServerFolder(server.name));

            actions.append(copyAddressButton, startButton, folderButton);
            row.append(details, actions);
            listEl.appendChild(row);
        });
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        listEl.textContent = `No se pudieron cargar los servidores: ${detail}`;
        if (statusEl) statusEl.textContent = `Error al actualizar la lista: ${detail}`;
    }
}

async function launchLocalServer(serverName) {
    const statusEl = document.getElementById("create-srv-status");
    const api = window.pywebview && window.pywebview.api;
    if (!api) {
        statusEl.textContent = "La API del launcher no está lista.";
        return;
    }

    try {
        const result = await api.start_local_server(serverName);
        if (!result || typeof result.msg !== "string") {
            throw new Error("La API devolvió una respuesta no válida.");
        }
        statusEl.textContent = result.msg;
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        statusEl.textContent = `No se pudo iniciar el servidor: ${detail}`;
    }
}

async function openLocalServerFolder(serverName) {
    const statusEl = document.getElementById("create-srv-status");
    const api = window.pywebview && window.pywebview.api;
    if (!api) {
        statusEl.textContent = "La API del launcher no está lista.";
        return;
    }

    try {
        const result = await api.open_server_folder(serverName);
        if (!result || typeof result.msg !== "string") {
            throw new Error("La API devolvió una respuesta no válida.");
        }
        statusEl.textContent = result.msg;
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        statusEl.textContent = `No se pudo abrir la carpeta: ${detail}`;
    }
}

async function pingSingleServer() {
    const summaryEl = document.getElementById("scan-summary");
    const api = window.pywebview && window.pywebview.api;
    if (!api) {
        summaryEl.textContent = "La API del launcher no está lista.";
        return;
    }

    const host = document.getElementById("ping-host-input").value.trim();
    const port = Number(document.getElementById("ping-port-input").value) || 25565;
    summaryEl.textContent = `Comprobando ${host}:${port}...`;

    try {
        const result = await api.check_server_status(host, port, 2.0);
        if (!result || typeof result.ok !== "boolean") {
            throw new Error("La API devolvió una respuesta no válida.");
        }
        if (!result.ok) {
            summaryEl.textContent = result.msg || "No se pudo comprobar el servidor.";
        } else if (result.online) {
            summaryEl.textContent = `En línea: ${result.host}:${result.port} (${result.ping_ms} ms)`;
        } else {
            summaryEl.textContent = `Sin respuesta en ${result.host}:${result.port}${result.error ? `: ${result.error}` : ""}`;
        }
    } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        summaryEl.textContent = `Error al comprobar el servidor: ${detail}`;
    }
}

// --- MÚSICA Y YOUTUBE ---
async function loadMusic() {
    const api = window.pywebview && window.pywebview.api;
    if (!api) return;

    try {
        const [localTracks, config] = await Promise.all([
            api.get_music_list(),
            api.get_config(),
        ]);
        songs = Array.isArray(localTracks) ? localTracks : [];
        savedYouTubeTracks = Array.isArray(config.music_library)
            ? config.music_library
                .filter(track => track && typeof track.title === "string")
                .map(track => {
                    const videoId = extractYouTubeId(track.videoId || track.url || "");
                    return videoId
                        ? { id: `youtube:${videoId}`, title: track.title, type: "YouTube", videoId, url: `https://www.youtube.com/watch?v=${videoId}` }
                        : null;
                })
                .filter(Boolean)
            : [];
        musicPlaylists = Array.isArray(config.music_playlists)
            ? config.music_playlists
                .filter(playlist => playlist && typeof playlist.id === "string" && typeof playlist.name === "string")
                .map(playlist => ({
                    id: playlist.id,
                    name: playlist.name,
                    trackIds: Array.isArray(playlist.trackIds)
                        ? playlist.trackIds.filter(trackId => typeof trackId === "string")
                        : [],
                }))
            : [];
        musicFavoriteIds = new Set(
            Array.isArray(config.music_favorites)
                ? config.music_favorites.filter(trackId => typeof trackId === "string")
                : []
        );
        musicLibraryTracks = [
            ...songs.map(track => ({ ...track, id: `local:${track.url}`, source: "local" })),
            ...savedYouTubeTracks.map(track => ({ ...track, source: "youtube" })),
        ];

        if (songs.length > 0) {
            setSong(0, false);
        } else {
            document.getElementById("song-title").textContent = "Elige música de tu biblioteca";
            document.getElementById("track-source").textContent = "Reproductor Integrado";
        }
        renderMusicLibrary();
        setMusicStatus(
            songs.length || savedYouTubeTracks.length
                ? `${songs.length} archivo(s) local(es) y ${savedYouTubeTracks.length} video(s) guardado(s).`
                : "Agrega archivos a la carpeta music o guarda enlaces de YouTube."
        );
    } catch (error) {
        setMusicStatus(`No se pudo cargar la biblioteca: ${error instanceof Error ? error.message : String(error)}`);
    }
}

function setMusicStatus(message) {
    const status = document.getElementById("music-library-status");
    if (status) status.textContent = message;
}

async function saveMusicCollection() {
    const api = window.pywebview && window.pywebview.api;
    if (!api) {
        setMusicStatus("La biblioteca se guarda cuando el launcher está abierto.");
        return false;
    }
    try {
        await api.save_config({
            music_library: savedYouTubeTracks.map(({ title, videoId }) => ({ title, videoId })),
            music_playlists: musicPlaylists,
            music_favorites: Array.from(musicFavoriteIds),
        });
        return true;
    } catch (error) {
        setMusicStatus(`No se pudo guardar la biblioteca: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
}

async function refreshMusicLibrary() {
    await loadMusic();
}

function populateMusicPlaylistControls() {
    const filter = document.getElementById("music-playlist-filter");
    const target = document.getElementById("music-playlist-target");
    const selectedFilter = filter.value;
    const selectedTarget = target.value;

    filter.replaceChildren();
    [
        { value: "all", label: "Toda la biblioteca" },
        { value: "favorites", label: "Favoritos" },
        ...musicPlaylists.map(playlist => ({ value: playlist.id, label: playlist.name })),
    ].forEach(item => {
        const option = document.createElement("option");
        option.value = item.value;
        option.textContent = item.label;
        filter.appendChild(option);
    });
    filter.value = [...filter.options].some(option => option.value === selectedFilter) ? selectedFilter : "all";

    target.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Agregar a playlist...";
    target.appendChild(placeholder);
    musicPlaylists.forEach(playlist => {
        const option = document.createElement("option");
        option.value = playlist.id;
        option.textContent = playlist.name;
        target.appendChild(option);
    });
    target.value = [...target.options].some(option => option.value === selectedTarget) ? selectedTarget : "";
}

function renderMusicLibrary() {
    const list = document.getElementById("music-library-list");
    if (!list) return;

    populateMusicPlaylistControls();
    list.replaceChildren();
    const query = document.getElementById("music-search").value.trim().toLocaleLowerCase();
    const selectedFilter = document.getElementById("music-playlist-filter").value;
    const activePlaylist = musicPlaylists.find(playlist => playlist.id === selectedFilter);
    const filteredTracks = musicLibraryTracks.filter(track => {
        const matchesQuery = !query || track.title.toLocaleLowerCase().includes(query);
        const matchesFilter = selectedFilter === "all"
            || (selectedFilter === "favorites" && musicFavoriteIds.has(track.id))
            || (activePlaylist && activePlaylist.trackIds.includes(track.id));
        return matchesQuery && matchesFilter;
    });

    if (filteredTracks.length === 0) {
        const empty = document.createElement("p");
        empty.className = "helper-text music-library-empty";
        empty.textContent = musicLibraryTracks.length
            ? "No hay pistas que coincidan con este filtro."
            : "No hay música todavía. Agrega archivos MP3, WAV u OGG a la carpeta music o guarda un enlace de YouTube.";
        list.appendChild(empty);
        return;
    }

    filteredTracks.forEach(track => {
        const row = document.createElement("article");
        row.className = "music-track-row";

        const info = document.createElement("div");
        info.className = "music-track-info";
        const title = document.createElement("strong");
        title.textContent = track.title;
        const source = document.createElement("small");
        source.textContent = track.source === "local" ? "Archivo local" : "Video oficial de YouTube";
        info.append(title, source);

        const actions = document.createElement("div");
        actions.className = "music-track-actions";
        const playButton = document.createElement("button");
        playButton.type = "button";
        playButton.className = "mini-play-btn music-track-play";
        playButton.textContent = track.source === "local" ? "Reproducir" : "Abrir video";
        playButton.addEventListener("click", () => playMusicTrack(track.id));
        actions.appendChild(playButton);

        const favoriteButton = document.createElement("button");
        favoriteButton.type = "button";
        favoriteButton.className = "secondary-btn music-favorite-btn";
        favoriteButton.textContent = musicFavoriteIds.has(track.id) ? "♥" : "♡";
        favoriteButton.setAttribute("aria-label", musicFavoriteIds.has(track.id) ? "Quitar de favoritos" : "Agregar a favoritos");
        favoriteButton.addEventListener("click", () => toggleMusicFavorite(track.id));
        actions.appendChild(favoriteButton);

        const targetPlaylist = document.getElementById("music-playlist-target").value;
        const playlistButton = document.createElement("button");
        playlistButton.type = "button";
        playlistButton.className = "secondary-btn";
        if (activePlaylist) {
            playlistButton.textContent = "Quitar de playlist";
            playlistButton.disabled = !activePlaylist.trackIds.includes(track.id);
            playlistButton.addEventListener("click", () => removeMusicTrackFromPlaylist(activePlaylist.id, track.id));
        } else {
            playlistButton.textContent = "Agregar a playlist";
            playlistButton.disabled = !targetPlaylist;
            playlistButton.addEventListener("click", () => addMusicTrackToPlaylist(targetPlaylist, track.id));
        }
        actions.appendChild(playlistButton);

        if (track.source === "youtube") {
            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.className = "secondary-btn";
            removeButton.textContent = "Quitar";
            removeButton.setAttribute("aria-label", `Quitar ${track.title} de la biblioteca`);
            removeButton.addEventListener("click", () => removeYouTubeTrack(track.id));
            actions.appendChild(removeButton);
        }

        row.append(info, actions);
        list.appendChild(row);
    });
}

async function createMusicPlaylist() {
    const input = document.getElementById("music-playlist-name");
    const name = input.value.trim();
    if (!name) {
        setMusicStatus("Escribe un nombre para la playlist.");
        input.focus();
        return;
    }
    if (musicPlaylists.some(playlist => playlist.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
        setMusicStatus("Ya existe una playlist con ese nombre.");
        return;
    }

    const id = `playlist-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    musicPlaylists.push({ id, name, trackIds: [] });
    if (!await saveMusicCollection()) {
        musicPlaylists.pop();
        renderMusicLibrary();
        return;
    }
    input.value = "";
    renderMusicLibrary();
    document.getElementById("music-playlist-filter").value = id;
    renderMusicLibrary();
    setMusicStatus(`Playlist "${name}" creada.`);
}

async function addMusicTrackToPlaylist(playlistId, trackId) {
    const playlist = musicPlaylists.find(item => item.id === playlistId);
    if (!playlist) {
        setMusicStatus("Primero crea y selecciona una playlist.");
        return;
    }
    if (playlist.trackIds.includes(trackId)) {
        setMusicStatus("Esa pista ya está en la playlist.");
        return;
    }
    playlist.trackIds.push(trackId);
    if (!await saveMusicCollection()) {
        playlist.trackIds.pop();
        renderMusicLibrary();
        return;
    }
    renderMusicLibrary();
    setMusicStatus(`Pista agregada a "${playlist.name}".`);
}

async function removeMusicTrackFromPlaylist(playlistId, trackId) {
    const playlist = musicPlaylists.find(item => item.id === playlistId);
    if (!playlist) return;
    const previousTrackIds = [...playlist.trackIds];
    playlist.trackIds = playlist.trackIds.filter(id => id !== trackId);
    if (!await saveMusicCollection()) {
        playlist.trackIds = previousTrackIds;
        renderMusicLibrary();
        return;
    }
    renderMusicLibrary();
    setMusicStatus(`Pista quitada de "${playlist.name}".`);
}

async function toggleMusicFavorite(trackId) {
    const wasFavorite = musicFavoriteIds.has(trackId);
    if (musicFavoriteIds.has(trackId)) {
        musicFavoriteIds.delete(trackId);
    } else {
        musicFavoriteIds.add(trackId);
    }
    if (!await saveMusicCollection()) {
        if (wasFavorite) musicFavoriteIds.add(trackId);
        else musicFavoriteIds.delete(trackId);
    }
    renderMusicLibrary();
}

async function saveYouTubeTrack() {
    const titleInput = document.getElementById("youtube-track-title");
    const urlInput = document.getElementById("youtube-library-url");
    const videoId = extractYouTubeId(urlInput.value);
    if (!videoId) {
        setMusicStatus("Pega un enlace válido de YouTube.");
        urlInput.focus();
        return;
    }
    if (savedYouTubeTracks.some(track => track.videoId === videoId)) {
        setMusicStatus("Ese video ya está guardado en tu biblioteca.");
        return;
    }

    const title = titleInput.value.trim() || `Video de YouTube (${videoId})`;
    const track = { id: `youtube:${videoId}`, title, type: "YouTube", videoId, url: `https://www.youtube.com/watch?v=${videoId}` };
    savedYouTubeTracks.push(track);
    musicLibraryTracks.push({ ...track, source: "youtube" });
    if (!await saveMusicCollection()) {
        savedYouTubeTracks.pop();
        musicLibraryTracks.pop();
        return;
    }
    titleInput.value = "";
    urlInput.value = "";
    renderMusicLibrary();
    setMusicStatus(`"${title}" se guardó en tu biblioteca.`);
}

async function removeYouTubeTrack(trackId) {
    const previousSavedTracks = savedYouTubeTracks;
    const previousLibraryTracks = musicLibraryTracks;
    const previousFavorites = new Set(musicFavoriteIds);
    const previousPlaylists = musicPlaylists.map(playlist => ({ ...playlist, trackIds: [...playlist.trackIds] }));
    savedYouTubeTracks = savedYouTubeTracks.filter(track => track.id !== trackId);
    musicLibraryTracks = musicLibraryTracks.filter(track => track.id !== trackId);
    musicFavoriteIds.delete(trackId);
    musicPlaylists.forEach(playlist => {
        playlist.trackIds = playlist.trackIds.filter(id => id !== trackId);
    });
    if (!await saveMusicCollection()) {
        savedYouTubeTracks = previousSavedTracks;
        musicLibraryTracks = previousLibraryTracks;
        musicFavoriteIds = previousFavorites;
        musicPlaylists = previousPlaylists;
        renderMusicLibrary();
        return;
    }
    renderMusicLibrary();
    setMusicStatus("Video quitado de tu biblioteca.");
}

function extractYouTubeId(input) {
    const trimmed = typeof input === "string" ? input.trim() : "";
    if (!trimmed) return null;
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    try {
        const url = new URL(trimmed);
        const host = url.hostname.toLowerCase();
        const isShortUrl = host === "youtu.be";
        const isYouTubeUrl = host === "youtube.com" || host.endsWith(".youtube.com");
        if (url.protocol !== "https:" && url.protocol !== "http:") return null;
        if (isShortUrl) {
            const videoId = url.pathname.split("/").filter(Boolean)[0];
            return videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId) ? videoId : null;
        }
        if (isYouTubeUrl) {
            const queryId = url.searchParams.get("v");
            if (queryId && /^[a-zA-Z0-9_-]{11}$/.test(queryId)) return queryId;
            const parts = url.pathname.split("/").filter(Boolean);
            const idx = parts.findIndex(p => p === "embed" || p === "shorts" || p === "live");
            if (idx !== -1 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) return parts[idx + 1];
        }
    } catch (_) {
        return null;
    }
    return null;
}

function loadYouTubePlayer(rawInput, title = "") {
    const input = typeof rawInput === "string" ? rawInput : document.getElementById("youtube-library-url").value;
    const box = document.getElementById("platform-embed-box");
    const statusEl = document.getElementById("yt-status");
    const videoId = extractYouTubeId(input);

    if (!videoId) {
        statusEl.innerText = "No se reconoció un enlace o ID válido de YouTube.";
        box.replaceChildren();
        return;
    }

    const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
    const iframe = document.createElement("iframe");
    iframe.src = embedUrl;
    iframe.title = "Reproductor oficial de YouTube";
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    box.replaceChildren(iframe);
    statusEl.innerText = "Video abierto en el reproductor oficial de YouTube.";
    activeMusicType = "youtube";
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    document.getElementById("song-title").textContent = title || `Video de YouTube (${videoId})`;
    document.getElementById("track-source").textContent = "YouTube · usa los controles del video";
    document.getElementById("play-pause-btn").disabled = true;
    document.getElementById("prev-song-btn").disabled = true;
    document.getElementById("next-song-btn").disabled = true;
    document.getElementById("equalizer").classList.remove("playing");
}

function playMusicTrack(trackId) {
    const track = musicLibraryTracks.find(item => item.id === trackId);
    if (!track) {
        setMusicStatus("No se encontró esa pista en la biblioteca.");
        return;
    }
    if (track.source === "youtube") {
        loadYouTubePlayer(track.url, track.title);
        return;
    }

    const index = songs.findIndex(song => song.url === track.url);
    if (index < 0) {
        setMusicStatus("El archivo ya no está disponible. Actualiza la biblioteca.");
        return;
    }
    setSong(index, true);
}

function setSong(index, autoplay = true) {
    const track = songs[index];
    if (!track) return;
    currentSongIndex = index;
    activeMusicType = "local";
    document.getElementById("platform-embed-box").replaceChildren();
    audio.src = track.url;
    document.getElementById("song-title").innerText = track.title;
    document.getElementById("track-source").innerText = track.type;
    document.getElementById("play-pause-btn").disabled = false;
    document.getElementById("prev-song-btn").disabled = false;
    document.getElementById("next-song-btn").disabled = false;
    if (autoplay) {
        audio.play().then(() => {
            document.getElementById("play-pause-btn").innerText = "⏸";
            document.getElementById("equalizer").classList.add("playing");
        }).catch(error => {
            setMusicStatus(`No se pudo reproducir el archivo: ${error instanceof Error ? error.message : String(error)}`);
        });
    } else {
        document.getElementById("play-pause-btn").innerText = "▶";
        document.getElementById("equalizer").classList.remove("playing");
    }
}

function togglePlay() {
    if (songs.length === 0 || activeMusicType !== "local") return;
    const btn = document.getElementById("play-pause-btn");
    const eq = document.getElementById("equalizer");
    if (audio.paused) {
        audio.play().then(() => {
            btn.innerText = "⏸";
            eq.classList.add("playing");
        }).catch(error => {
            setMusicStatus(`No se pudo reanudar el audio: ${error instanceof Error ? error.message : String(error)}`);
        });
    } else {
        audio.pause();
        btn.innerText = "▶";
        eq.classList.remove("playing");
    }
}

function nextSong() {
    if (songs.length === 0 || activeMusicType !== "local") return;
    setSong((currentSongIndex + 1) % songs.length, true);
}

function prevSong() {
    if (songs.length === 0 || activeMusicType !== "local") return;
    setSong((currentSongIndex - 1 + songs.length) % songs.length, true);
}

audio.onended = () => nextSong();

volumeSlider.oninput = async (e) => {
    const vol = Number(e.target.value);
    audio.volume = vol;
    if (window.pywebview && window.pywebview.api) {
        await window.pywebview.api.save_config({ volume: vol });
    }
};