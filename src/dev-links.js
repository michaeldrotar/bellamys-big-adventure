export const modelId = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export const modelHref = (id) => `./models.html?model=${encodeURIComponent(id)}`;
export const modelFromUrl = () => new URLSearchParams(location.search).get('model');
