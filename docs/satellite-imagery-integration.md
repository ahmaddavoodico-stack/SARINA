# SARINA Satellite Imagery Integration

The 3D farm terrain accepts a georeferenced raster export and drapes it over the farm parcel surface. The imagery provider is intentionally configurable; no commercial imagery provider is enabled by default.

## Required Vite settings

- `VITE_SARINA_SATELLITE_EXPORT_TEMPLATE`: public image-export URL template. Supported placeholders: `{minLon}`, `{minLat}`, `{maxLon}`, `{maxLat}`, `{width}`, `{height}`.
- `VITE_SARINA_SATELLITE_PROVIDER`: short provider identifier saved with the farm map layout.
- `VITE_SARINA_SATELLITE_ATTRIBUTION`: required attribution text shown beside the imagery.
- `VITE_SARINA_SATELLITE_DATE_LABEL`: date or date-range label supplied by the provider. Use an explicit unknown label if acquisition metadata is unavailable.

The export must be north-up, cover the requested EPSG:4326 bounding box, and return a browser-readable image with CORS enabled. The renderer requests a 1024-pixel-wide image and calculates the height from the geographic bounding-box aspect ratio.

## Security and licensing

Do not put provider secrets, client secrets, or long-lived access tokens in `VITE_*` variables; they are public in the browser bundle. Authenticated providers must be called through a secured server-side proxy such as a Supabase Edge Function.

Before enabling a source for farmer-facing production use, verify that its license permits commercial redistribution/display, the service terms allow the intended traffic, attribution is displayed, and image acquisition dates are available. Esri World Imagery and EOxCloudless non-commercial layers are not configured as production defaults.\n\n## Preferred free-data path\n\nUse the public Earth Search STAC catalog to find recent Sentinel-2 L2A scenes and their Cloud-Optimized GeoTIFF assets: [Earth Search](https://earth-search.aws.element84.com/v1/collections/sentinel-2-c1-l2a). The corresponding AWS Open Data dataset is free and does not require an AWS account. Copernicus Sentinel data is free, full and open for commercial and non-commercial use under its Sentinel data legal notice. New Sentinel-2 scenes are added regularly, typically within hours after becoming available. Earth Search is best-effort and does not provide a production SLA. See the [Copernicus Sentinel-2 data page](https://dataspace.copernicus.eu/data-collections/copernicus-sentinel-missions/sentinel-2) and [Sentinel data legal notice](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice).\n\nSentinel-2 is a 10 m product with a nominal five-day revisit; it is suitable for broad land-cover, vegetation, water and change monitoring, not precise single-tree, small-pond or building-footprint detection. A server-side raster-rendering step is still required to crop/reproject the selected COG to a farm bounding box and return the image plus the exact acquisition timestamp. This renderer is not yet deployed.

## Geospatial workflow

- Farm boundaries and placed assets use WGS84 / EPSG:4326 coordinates.
- Satellite pixels are used as a visual reference only; they are not automatically classified into buildings, ponds, roads, or trees.
- Existing `farm_assets` and `farm_map_features` geometries are loaded into the 3D scene.
- Farmer-placed points and drawn paths are converted from the map surface to geographic coordinates and persisted to the existing spatial tables.
- Tree-grid proposals are generated from recorded tree count and spacing, clipped to the farm boundary, and screened against mapped linear infrastructure and existing point assets. The farmer must review and save the proposed layout.
- Estimated pond footprints are stored as unconfirmed geometry until a precise outline is surveyed or drawn.
