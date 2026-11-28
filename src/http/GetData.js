import apiClient from "./apiClient";

// Define and export the function
const GetDataById = async () => {
  try {
    const response = await apiClient.get(`/player`, {
      headers: {
        "Authorization": `Bearer ${localStorage.getItem("access_token")}`}
    });
    return response.status === 200 ? response.data : false;
  } catch (error) {
    console.error("Error fetching player data:", error);
    return false;
  }
};

export const GetRating = async () => {
  try {
    const response = await apiClient.get(`/rating`, {
      headers: {
        "Authorization": `Bearer ${localStorage.getItem("access_token")}`}
    });

    return response.status === 200 ? response.data : false;
  } catch (error) {
    console.error("Error fetching rating data:", error);
    return false;
  }
};

export const GetEventRating = async () => {
  const response = await apiClient.get('/rating/event');
  return response.data;
};

export const GetGuildCatalog = async (signal) => {
  const response = await apiClient.get('/guild/catalog', { signal });
  const guilds = response.data?.data;
  if (!Array.isArray(guilds)) throw new Error('Некорректный ответ каталога гильдий');
  return guilds;
};

export const GetGrandGame = async () => {
  try {
    const response = await apiClient.get(`/grandgame`, {
      headers: {
        "Authorization": `Bearer ${localStorage.getItem("access_token")}`}
    });

    return response.status === 200 ? response.data : false;
  } catch (error) {
    console.error("Error fetching grand game data:", error);
    return false;
  }
};

export const GetTournament = async () => {
  try {
    const response = await apiClient.get(`/tournament`, {
      headers: {
        "Authorization": `Bearer ${localStorage.getItem("access_token")}`}
    });

    return response.status === 200 ? response.data : false;
  } catch (error) {
    console.error("Error fetching tournament data:", error);
    return false;
  }
};


export const GetItemById = async (itemId, characterLevel) => {
  try {
    const response = await apiClient.get(`/item/${itemId}`, { params: { character_level: characterLevel } });
    return response.status === 200 ? response.data : false;
  } catch (error) {
    console.error("Error fetching item data:", error);
    return false;
  }
};

export default GetDataById;
