/* Xweather MapsGL SDK - loaded via CDN, exposes global aerisweather */
declare global {
  interface Window {
    aerisweather?: {
      mapsgl: {
        Account: new (clientId: string, clientSecret: string) => unknown;
        LeafletMapController: new (
          map: L.Map,
          options: { account: unknown }
        ) => {
          on: (event: string, cb: () => void) => void;
          addWeatherLayer: (code: string, options?: object) => void;
          removeWeatherLayer: (code: string) => void;
          setWeatherLayerVisibility: (code: string, visible: boolean) => void;
        };
      };
    };
  }
}

export {};
