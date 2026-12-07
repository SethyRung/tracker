export default defineNuxtRouteMiddleware(async (to) => {
  const isHome = to.path === "/";
  if (!isHome && to.path !== "/rooms" && to.path !== "/rooms/") {
    return;
  }

  const { loggedIn } = useUserSession();
  if (!loggedIn.value) {
    return;
  }

  const { data } = await useRoomMembershipsRequest();
  if (!isSuccessResponse(data.value)) {
    return isHome ? navigateTo("/rooms") : undefined;
  }

  if (isHome || data.value.data.length === 0) {
    return navigateTo(resolveRoomLanding(data.value.data));
  }
});
