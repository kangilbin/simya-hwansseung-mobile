import { memo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { NaverMapView, type NaverMapViewRef } from '@mj-studio/react-native-naver-map';
import { space } from '../design/tokens';
import { LocateButton } from './LocateButton';
import { MyLocationMarker, useMyLocation } from './MyLocation';

/** 경로를 찾기 전의 지도 탭: 서울 중심의 빈 지도 */
export const BaseMap = memo(function BaseMap() {
  const mapRef = useRef<NaverMapViewRef>(null);
  const me = useMyLocation(mapRef);
  return (
    <View style={StyleSheet.absoluteFill}>
      <NaverMapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: 37.46, longitude: 126.88, latitudeDelta: 0.2, longitudeDelta: 0.22 }}
        isShowCompass={false}
        isShowScaleBar={false}
        isShowZoomControls={false}
        isShowLocationButton={false}
        isRotateGesturesEnabled={false}
        isTiltGesturesEnabled={false}
        logoAlign="TopLeft"
        locale="ko"
      >
        {me.fix ? <MyLocationMarker fix={me.fix} /> : null}
      </NaverMapView>
      <LocateButton floating onPress={me.press} loading={me.loading} active={me.fix !== null} label="내 위치 보기" style={styles.locate} />
    </View>
  );
});

const styles = StyleSheet.create({
  locate: { position: 'absolute', right: space.md, bottom: space.md },
});
