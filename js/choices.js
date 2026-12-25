// Variables narrativas: no se muestran en la interfaz.
const routeDefaults = Object.freeze({
    samaelHappiness: 0, firstTask: "cake", cakeStyle: null,
    treeStyle: null, giftStyle: null, sawPhoto: false,
    completedTasks: []
});
const routeVariables = {};
function resetRouteVariables(saved = {}) {
    Object.keys(routeVariables).forEach(key => delete routeVariables[key]);
    Object.assign(routeVariables, structuredClone(routeDefaults), saved || {});
    routeVariables.samaelHappiness = Number(routeVariables.samaelHappiness) || 0;
    if (!["cake","tree","gift"].includes(routeVariables.firstTask)) routeVariables.firstTask = "cake";
    if (!Array.isArray(routeVariables.completedTasks)) routeVariables.completedTasks = [];
}
function addSamaelHappiness(amount) {
    routeVariables.samaelHappiness += Number(amount) || 0;
}
function applyChoice(choice) {
    if (choice.effects?.samaelHappiness != null) addSamaelHappiness(choice.effects.samaelHappiness);
    if (choice.set) Object.assign(routeVariables, choice.set);
}
resetRouteVariables();
