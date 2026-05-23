import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  Dimensions,
  Platform,
  FlatList,
  Linking,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import * as LocalAuthentication from 'expo-local-authentication';
import * as MediaLibrary from 'expo-media-library';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MapPreview from './MapPreview';

const { width, height } = Dimensions.get('window');

/**
 * Estados do App:
 * - 'authenticating': Tela de biometria
 * - 'menu': Menu Principal
 * - 'business_card': Tela do Cartão de Visita
 * - 'business_cards_list': Lista de Cartões de Visita Salvos
 * - 'diary_form': Tela de formulário de registro de localização
 * - 'diary_reports': Lista de registros salvos
 * - 'camera': Modal de câmera
 */
export default function App() {
  // Estados de autenticação
  const [appState, setAppState] = useState('authenticating');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authMessage, setAuthMessage] = useState('Toque para autenticar com biometria');

  // Estados do Cartão de Visita
  const [bcName, setBcName] = useState('');
  const [bcCourse, setBcCourse] = useState('');
  const [bcPhoto, setBcPhoto] = useState(null);
  const [bcLocation, setBcLocation] = useState(null);
  const [photoTarget, setPhotoTarget] = useState('diary'); // 'diary' ou 'business_card'
  const [savedCards, setSavedCards] = useState([]);
  const [isSavingCard, setIsSavingCard] = useState(false);

  // Estados do formulário
  const [inspectionName, setInspectionName] = useState('');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [photoUri, setPhotoUri] = useState(null);
  const [locationCoords, setLocationCoords] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Estados da câmera
  const [cameraActive, setCameraActive] = useState(false);
  const cameraRef = useRef(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [savedReports, setSavedReports] = useState([]);

  // Estados de permissões
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [mediaPermission, requestMediaPermission] = MediaLibrary.usePermissions();
  const [locationPermission, setLocationPermission] = useState(null);

  /**
   * Efeito: Solicitar permissões ao inicializar
   */
  useEffect(() => {
    initializePermissions();
  }, []);

  /**
   * Inicializa todas as permissões necessárias
   */
  async function initializePermissions() {
    // Câmera
    if (!cameraPermission?.granted) {
      await requestCameraPermission();
    }

    // Mídia (Galeria)
    if (!mediaPermission?.granted) {
      await requestMediaPermission();
    }

    // Localização
    const { status } = await Location.requestForegroundPermissionsAsync();
    setLocationPermission(status === 'granted');
  }

  /**
   * TELA 1: Autenticação Biométrica
   */
  async function handleBiometricAuthentication() {
    setIsAuthenticating(true);
    setAuthMessage('Aguarde...');

    try {
      // Verificar se o dispositivo tem biometria disponível
      if (Platform.OS === 'web') {
        Alert.alert(
          'Biometria indisponível no navegador',
          'Use um dispositivo móvel com Expo Go para testar a autenticação biométrica.',
          [{ text: 'OK', onPress: () => setAppState('menu') }]
        );
        setIsAuthenticating(false);
        return;
      }

      const compatible = await LocalAuthentication.hasHardwareAsync();
      if (!compatible) {
        Alert.alert(
          'Biometria não disponível',
          'Este dispositivo não suporta autenticação biométrica. Você será autenticado automaticamente.',
          [{ text: 'OK', onPress: () => setAppState('menu') }]
        );
        setIsAuthenticating(false);
        return;
      }

      // Verificar tipos de autenticação disponíveis
      const supportedAuth = await LocalAuthentication.supportedAuthenticationTypesAsync();
      if (supportedAuth.length === 0) {
        Alert.alert(
          'Nenhuma biometria configurada',
          'Você será autenticado automaticamente para continuar.',
          [{ text: 'OK', onPress: () => setAppState('menu') }]
        );
        setIsAuthenticating(false);
        return;
      }

      // Tentar autenticar
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Autentique-se para acessar a inspeção',
        fallbackLabel: 'Usar código de acesso',
        disableDeviceFallback: false,
      });

      if (result.success) {
        setAuthMessage('Autenticação bem-sucedida!');
        setAppState('menu');
      } else {
        setAuthMessage('Autenticação falhou. Tente novamente.');
      }
    } catch (error) {
      console.error('Erro na autenticação:', error);
      setAuthMessage('Erro na autenticação. Tente novamente.');
    } finally {
      setIsAuthenticating(false);
    }
  }

  /**
   * TELA 2: Captura de Câmera
   */
  async function handleCapturePhoto() {
    if (!cameraRef.current || !cameraReady) {
      Alert.alert('Câmera não pronta', 'Aguarde um momento e tente novamente.');
      return;
    }

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.7,
        skipProcessing: false,
      });

      let finalUri = photo.uri;

      // 1. Salvar na pasta permanente do app (apenas no celular, Web não suporta)
      if (Platform.OS !== 'web') {
        try {
          const fileName = `photo_${Date.now()}.jpg`;
          const permanentPath = FileSystem.documentDirectory + fileName;
          await FileSystem.copyAsync({ from: photo.uri, to: permanentPath });
          finalUri = permanentPath;
        } catch (fsError) {
          console.error('Erro ao salvar permanentemente:', fsError);
        }
      }

      // 2. Tentar salvar também na galeria do celular (opcional)
      if (mediaPermission?.granted) {
        try {
          await MediaLibrary.createAssetAsync(finalUri);
          Alert.alert('Sucesso', 'Foto salva no app e na galeria!');
        } catch (mediaError) {
          console.log('Restrição da galeria:', mediaError);
          Alert.alert('Sucesso', 'Foto salva no app! (Bloqueada na galeria pelo Android).');
        }
      } else {
        Alert.alert('Sucesso', 'Foto capturada e salva no app!');
      }

      // Define a foto no estado correspondente (Cartão ou Diário)
      if (photoTarget === 'business_card') setBcPhoto(finalUri);
      else setPhotoUri(finalUri);

      setCameraActive(false);
    } catch (error) {
      console.error('Erro ao capturar foto:', error);
      Alert.alert('Erro', 'Falha ao capturar a foto.');
    }
  }

  /**
   * TELA 2.1: Escolher Foto da Galeria
   */
  async function handlePickImage(target = 'diary') {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.7,
      });

      if (!result.canceled) {
        const pickedUri = result.assets[0].uri;
        let finalUri = pickedUri;
        
        // Copiar para a pasta permanente do app (apenas celular)
        if (Platform.OS !== 'web') {
          const fileName = `gallery_${Date.now()}.jpg`;
          const permanentPath = FileSystem.documentDirectory + fileName;
          await FileSystem.copyAsync({ from: pickedUri, to: permanentPath });
          finalUri = permanentPath;
        }

        if (target === 'business_card') setBcPhoto(finalUri);
        else setPhotoUri(finalUri);
      }
    } catch (error) {
      console.error('Erro ao escolher imagem:', error);
      Alert.alert('Erro', 'Falha ao carregar a foto da galeria.');
    }
  }

  /**
   * Capturar localização GPS
   */
  async function handleCaptureLocation(target = 'diary') {
    if (!locationPermission) {
      Alert.alert(
        'Permissão negada',
        'Permita acesso à localização nas configurações do app.'
      );
      return;
    }

    try {
      Alert.alert('Aguarde', 'Obtendo localização...');
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Highest,
        timeout: 10000,
      });

      if (target === 'business_card') {
        setBcLocation({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          accuracy: location.coords.accuracy,
        });
      } else {
        setLocationCoords({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          accuracy: location.coords.accuracy,
        });
      }

      Alert.alert(
        'Localização capturada',
        `Lat: ${location.coords.latitude.toFixed(5)}\nLng: ${location.coords.longitude.toFixed(5)}`
      );
    } catch (error) {
      console.error('Erro ao capturar localização:', error);
      Alert.alert('Erro', 'Falha ao capturar a localização. Tente novamente.');
    }
  }

  /**
   * Salvar Cartão de Visita
   */
  async function handleSaveBusinessCard() {
    if (!bcName.trim() || !bcCourse.trim()) {
      Alert.alert('Campos obrigatórios', 'Preencha o nome e o curso do aluno.');
      return;
    }

    setIsSavingCard(true);

    try {
      const newCard = {
        id: Date.now().toString(),
        name: bcName,
        course: bcCourse,
        photoUri: bcPhoto,
        location: bcLocation,
        timestamp: new Date().toISOString(),
      };

      const storedCards = await AsyncStorage.getItem('@business_cards');
      let currentCards = [];
      try {
        currentCards = storedCards ? JSON.parse(storedCards) : [];
        if (!Array.isArray(currentCards)) currentCards = [];
      } catch (e) {
        currentCards = [];
      }
      const updatedCards = [newCard, ...currentCards];
      await AsyncStorage.setItem('@business_cards', JSON.stringify(updatedCards));

      Alert.alert('Sucesso', 'Cartão de Visita salvo!', [
        {
          text: 'OK',
          onPress: () => {
            setBcName('');
            setBcCourse('');
            setBcPhoto(null);
            setBcLocation(null);
            handleViewBusinessCards();
          },
        },
      ]);
    } catch (error) {
      console.error('Erro ao salvar cartão:', error);
      Alert.alert('Erro', 'Falha ao salvar o cartão.');
    } finally {
      setIsSavingCard(false);
    }
  }

  /**
   * Carregar Cartões Salvos
   */
  async function handleViewBusinessCards() {
    try {
      const storedCards = await AsyncStorage.getItem('@business_cards');
      if (storedCards) {
        try {
          const parsed = JSON.parse(storedCards);
          setSavedCards(Array.isArray(parsed) ? parsed : []);
        } catch (e) {
          setSavedCards([]);
        }
      }
      setAppState('business_cards_list');
    } catch (error) {
      Alert.alert('Erro', 'Não foi possível carregar os cartões.');
    }
  }

  /**
   * Salvar Relatório de Inspeção
   */
  async function handleSaveReport() {
    // Validações
    if (!inspectionName.trim()) {
      Alert.alert('Campo obrigatório', 'Digite o nome/local do registro.');
      return;
    }

    if (!photoUri) {
      Alert.alert('Foto necessária', 'Capture uma foto antes de salvar.');
      return;
    }

    if (!locationCoords) {
      Alert.alert('Localização necessária', 'Capture a localização antes de salvar.');
      return;
    }

    setIsSaving(true);

    try {
      const report = {
        id: Date.now().toString(),
        name: inspectionName,
        notes: inspectionNotes || 'Sem observações',
        photoUri: photoUri,
        latitude: locationCoords.latitude,
        longitude: locationCoords.longitude,
        timestamp: new Date().toISOString(),
      };

      // Salvar no AsyncStorage de forma permanente
      const storedReports = await AsyncStorage.getItem('@inspection_reports');
      let currentReports = [];
      try {
        currentReports = storedReports ? JSON.parse(storedReports) : [];
        if (!Array.isArray(currentReports)) currentReports = [];
      } catch (e) {
        currentReports = []; // Ignora o erro se o banco de dados estiver corrompido
      }
      const updatedReports = [report, ...currentReports];
      await AsyncStorage.setItem('@inspection_reports', JSON.stringify(updatedReports));

      console.log('Relatório salvo:', report);

      // Exibir sucesso
      Alert.alert(
        'Registro salvo com sucesso!',
        `Local: ${inspectionName}\nData: ${new Date().toLocaleString()}\nGPS: (${locationCoords.latitude.toFixed(5)}, ${locationCoords.longitude.toFixed(5)})`,
        [
          {
            text: 'OK',
            onPress: () => {
              // Limpar formulário
              setInspectionName('');
              setInspectionNotes('');
              setPhotoUri(null);
              setLocationCoords(null);
                // Redireciona para a lista automaticamente após salvar
                handleViewReports();
            },
          },
        ]
      );
    } catch (error) {
      console.error('Erro ao salvar:', error);
      Alert.alert('Erro', 'Falha ao salvar o relatório.');
    } finally {
      setIsSaving(false);
    }
  }

  /**
   * Carregar relatórios salvos
   */
  async function handleViewReports() {
    try {
      const storedReports = await AsyncStorage.getItem('@inspection_reports');
      if (storedReports) {
        try {
          const parsed = JSON.parse(storedReports);
          setSavedReports(Array.isArray(parsed) ? parsed : []);
        } catch (e) {
          setSavedReports([]);
        }
      }
      setAppState('diary_reports');
    } catch (error) {
      Alert.alert('Erro', 'Não foi possível carregar os relatórios.');
    }
  }

  /**
   * RENDER: Tela de Autenticação
   */
  if (appState === 'authenticating') {
    return (
      <SafeAreaView style={styles.authContainer}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.authContent}>
          {/* Logo/Header */}
          <View style={styles.authHeader}>
            <Text style={styles.authTitle}>Inspeção de Campo</Text>
            <Text style={styles.authSubtitle}>Sistema Seguro</Text>
          </View>

          {/* Ícone/Imagem */}
          <View style={styles.authIconContainer}>
            <Text style={styles.authIcon}>SEC</Text>
          </View>

          {/* Mensagem */}
          <Text style={styles.authMessage}>{authMessage}</Text>

          {/* Botão de Autenticação */}
          <TouchableOpacity
            style={[
              styles.authButton,
              isAuthenticating && styles.authButtonDisabled,
            ]}
            onPress={handleBiometricAuthentication}
            disabled={isAuthenticating}
          >
            {isAuthenticating ? (
              <ActivityIndicator size="large" color="#fff" />
            ) : (
              <>
                <Text style={styles.authButtonText}>Autenticar</Text>
              </>
            )}
          </TouchableOpacity>

          {Platform.OS === 'web' && (
            <TouchableOpacity
              style={styles.authFallbackButton}
              onPress={() => setAppState('menu')}
            >
              <Text style={styles.authFallbackText}>Continuar sem biometria</Text>
            </TouchableOpacity>
          )}

          {/* Rodapé */}
          <Text style={styles.authFooter}>
            Use seu biométrico para continuar
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  /**
   * RENDER: Modal de Câmera (sobrepõe o formulário)
   */
  if (cameraActive) {
    return (
      <View style={styles.cameraContainer}>
        <CameraView
          style={styles.camera}
          ref={cameraRef}
          onCameraReady={() => setCameraReady(true)}
        />

        {/* Controles da Câmera */}
        <View style={styles.cameraControls}>
          <TouchableOpacity
            style={styles.cameraCancelButton}
            onPress={() => setCameraActive(false)}
          >
            <Text style={styles.cameraCancelText}>✕ Cancelar</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.cameraCaptureButton,
              !cameraReady && styles.cameraCaptureButtonDisabled,
            ]}
            onPress={handleCapturePhoto}
            disabled={!cameraReady}
          >
            <Text style={styles.cameraCaptureText}>Capturar</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  /**
   * RENDER: Tela de Menu
   */
  if (appState === 'menu') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#f8f9fa" />
        <View style={styles.menuContent}>
          <Text style={styles.menuTitle}>Menu Principal</Text>
          <Text style={styles.menuSubtitle}>Escolha uma atividade abaixo</Text>

          <TouchableOpacity style={styles.menuCard} onPress={() => setAppState('business_card')}>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuCardTitle}>Cartão de Visita</Text>
              <Text style={styles.menuCardDesc}>Crie seu cartão interativo com foto e GPS</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuCard} onPress={() => setAppState('diary_form')}>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuCardTitle}>Diário de Localização</Text>
              <Text style={styles.menuCardDesc}>Registre pontos no mapa com fotos</Text>
            </View>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  /**
   * RENDER: Tela do Cartão de Visita
   */
  if (appState === 'business_card') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#f8f9fa" />
        <ScrollView contentContainerStyle={styles.formContainer}>
          <View style={styles.reportsHeader}>
            <TouchableOpacity onPress={() => setAppState('menu')} style={styles.backButton}>
              <Text style={styles.backButtonText}>← Menu</Text>
            </TouchableOpacity>
            <View style={{ flex: 1, paddingLeft: 8 }}>
              <Text style={styles.reportsTitle}>Cartão</Text>
            </View>
            <TouchableOpacity style={styles.viewReportsBtn} onPress={handleViewBusinessCards}>
              <Text style={styles.viewReportsBtnText}>Ver Salvos</Text>
            </TouchableOpacity>
          </View>

          {/* Visão do Cartão Final */}
          <View style={styles.bcPreviewCard}>
            <View style={styles.bcImageContainer}>
              {bcPhoto ? (
                <Image source={{ uri: bcPhoto }} style={styles.bcImage} />
              ) : (
                <View style={styles.bcImagePlaceholder}>
                  <Text style={styles.bcPlaceholderText}>FOTO</Text>
                </View>
              )}
            </View>
            <Text style={styles.bcNameText}>{bcName || 'Seu Nome'}</Text>
            <Text style={styles.bcCourseText}>{bcCourse || 'Seu Curso'}</Text>
            {bcLocation ? (
              <Text style={styles.bcLocationText}>Lat: {bcLocation.latitude.toFixed(4)} | Lng: {bcLocation.longitude.toFixed(4)}</Text>
            ) : (
              <Text style={styles.bcLocationText}>Localização pendente</Text>
            )}
          </View>

          {/* Formulário de Edição do Cartão */}
          <View style={styles.formSection}>
            <Text style={styles.sectionTitle}>Editar Dados do Cartão</Text>
            <View style={styles.formGroup}>
              <Text style={styles.label}>Nome do Aluno</Text>
              <TextInput style={styles.input} value={bcName} onChangeText={setBcName} placeholder="Ex: João Silva" placeholderTextColor="#b0b8c1" />
            </View>
            <View style={styles.formGroup}>
              <Text style={styles.label}>Curso</Text>
              <TextInput style={styles.input} value={bcCourse} onChangeText={setBcCourse} placeholder="Ex: Engenharia de Software" placeholderTextColor="#b0b8c1" />
            </View>
            <TouchableOpacity style={[styles.actionButton, { marginBottom: 8 }]} onPress={() => { setPhotoTarget('business_card'); setCameraActive(true); }}>
              <Text style={styles.actionButtonText}>Tirar Foto de Perfil</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionButton, { marginBottom: 12, backgroundColor: '#5f6368' }]} onPress={() => handlePickImage('business_card')}>
              <Text style={styles.actionButtonText}>Escolher da Galeria</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionButton} onPress={() => handleCaptureLocation('business_card')} disabled={!locationPermission}>
              <Text style={styles.actionButtonText}>Obter Localização (GPS)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.saveButton, isSavingCard && styles.saveButtonDisabled, { marginTop: 16 }]}
              onPress={handleSaveBusinessCard}
              disabled={isSavingCard}
            >
              {isSavingCard ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.saveButtonText}>Salvar Cartão</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  /**
   * RENDER: Tela de Cartões Salvos
   */
  if (appState === 'business_cards_list') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#f8f9fa" />
        <View style={styles.reportsHeader}>
          <TouchableOpacity onPress={() => setAppState('menu')} style={styles.backButton}>
            <Text style={styles.backButtonText}>← Menu</Text>
          </TouchableOpacity>
          <Text style={styles.reportsTitle}>Cartões Salvos</Text>
        </View>
        
        {savedCards.length === 0 ? (
          <View style={styles.noReportsContainer}>
            <Text style={styles.noReportsText}>Nenhum cartão salvo ainda.</Text>
          </View>
        ) : (
          <FlatList
            data={savedCards}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.reportsList}
            renderItem={({ item }) => (
              <View style={styles.bcPreviewCard}>
                <View style={styles.bcImageContainer}>
                  {item.photoUri ? (
                    <Image source={{ uri: item.photoUri }} style={styles.bcImage} />
                  ) : (
                    <View style={styles.bcImagePlaceholder}>
                  <Text style={styles.bcPlaceholderText}>FOTO</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.bcNameText}>{item.name}</Text>
                <Text style={styles.bcCourseText}>{item.course}</Text>
                {item.location ? (
              <Text style={styles.bcLocationText}>Lat: {item.location.latitude.toFixed(4)} | Lng: {item.location.longitude.toFixed(4)}</Text>
                ) : (
              <Text style={styles.bcLocationText}>Localização pendente</Text>
                )}
              </View>
            )}
          />
        )}
      </SafeAreaView>
    );
  }

  /**
   * RENDER: Tela de Registros do Diário Salvos
   */
  if (appState === 'diary_reports') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#f8f9fa" />
        <View style={styles.reportsHeader}>
          <TouchableOpacity onPress={() => setAppState('diary_form')} style={styles.backButton}>
            <Text style={styles.backButtonText}>← Voltar</Text>
          </TouchableOpacity>
          <Text style={styles.reportsTitle}>Diário Salvo</Text>
        </View>
        
        {savedReports.length === 0 ? (
          <View style={styles.noReportsContainer}>
            <Text style={styles.noReportsText}>Nenhum relatório salvo ainda.</Text>
          </View>
        ) : (
          <FlatList
            data={savedReports}
            keyExtractor={(item, index) => item?.id ? String(item.id) : String(index)}
            contentContainerStyle={styles.reportsList}
            renderItem={({ item }) => (
              <View style={styles.reportCard}>
                {item.photoUri ? (
                  <Image source={{ uri: item.photoUri }} style={styles.reportImage} />
                ) : (
                  <View style={[styles.reportImage, { justifyContent: 'center', alignItems: 'center' }]}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#1a73e8' }}>FOTO</Text>
                  </View>
                )}
                <View style={styles.reportInfo}>
                  <Text style={styles.reportName}>{item.name}</Text>
                  <Text style={styles.reportDate}>{item.timestamp ? new Date(item.timestamp).toLocaleString() : 'Data desconhecida'}</Text>
                  <Text style={styles.reportNotes} numberOfLines={2}>{item.notes}</Text>
                  {item.latitude && item.longitude && (
                    <TouchableOpacity style={styles.openMapBtn} onPress={() => Linking.openURL(`https://maps.google.com/?q=${item.latitude},${item.longitude}`)}>
                  <Text style={styles.openMapBtnText}>Ver no Mapa</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}
          />
        )}
      </SafeAreaView>
    );
  }

  /**
   * RENDER: Tela do Formulário de Diário de Localização
   */
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#f8f9fa" />

      <ScrollView
        contentContainerStyle={styles.formContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.formHeader}>
          <TouchableOpacity onPress={() => setAppState('menu')} style={styles.backButton}>
            <Text style={styles.backButtonText}>← Menu</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, paddingLeft: 8 }}>
            <Text style={styles.formTitle}>Diário</Text>
            <Text style={styles.formSubtitle}>Registrar novo ponto</Text>
          </View>
          <TouchableOpacity style={styles.viewReportsBtn} onPress={handleViewReports}>
            <Text style={styles.viewReportsBtnText}>Ver Salvos</Text>
          </TouchableOpacity>
        </View>

        {/* Seção 1: Informações Básicas */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Informações Básicas</Text>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Nome do Local *</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Praça Central"
              value={inspectionName}
              onChangeText={setInspectionName}
              placeholderTextColor="#b0b8c1"
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>Observações</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Digite suas observações aqui..."
              value={inspectionNotes}
              onChangeText={setInspectionNotes}
              multiline
              numberOfLines={4}
              placeholderTextColor="#b0b8c1"
            />
          </View>
        </View>

        {/* Seção 2: Captura de Foto */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Evidência Fotográfica</Text>

          {photoUri && (
            <View style={styles.photoPreview}>
              <Image source={{ uri: photoUri }} style={styles.previewImage} />
              <TouchableOpacity
                style={styles.removePhotoButton}
                onPress={() => setPhotoUri(null)}
              >
            <Text style={styles.removePhotoText}>Remover foto</Text>
              </TouchableOpacity>
            </View>
          )}

          {!photoUri && (
            <View style={styles.noPhotoPlaceholder}>
          <Text style={styles.placeholderIcon}>FOTO</Text>
              <Text style={styles.placeholderText}>Nenhuma foto capturada</Text>
            </View>
          )}

          <View style={{ gap: 8 }}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => { setPhotoTarget('diary'); setCameraActive(true); }}
            >
          <Text style={styles.actionButtonText}>Tirar Nova Foto</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionButton, { backgroundColor: '#5f6368' }]}
              onPress={() => handlePickImage('diary')}
            >
          <Text style={styles.actionButtonText}>Escolher da Galeria</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Seção 3: Localização GPS */}
        <View style={styles.formSection}>
          <Text style={styles.sectionTitle}>Localização</Text>

          {locationCoords ? (
            <View style={styles.locationCard}>
          <Text style={styles.locationLabel}>Localização Capturada</Text>
              <Text style={styles.locationCoords}>
                Latitude: {locationCoords.latitude.toFixed(5)}
              </Text>
              <Text style={styles.locationCoords}>
                Longitude: {locationCoords.longitude.toFixed(5)}
              </Text>
              {locationCoords.accuracy && (
                <Text style={styles.locationAccuracy}>
                  Precisão: ±{locationCoords.accuracy.toFixed(0)}m
                </Text>
              )}

          <MapPreview style={styles.mapPreview} locationCoords={locationCoords} />

              <TouchableOpacity
                style={styles.removeCoordsButton}
                onPress={() => setLocationCoords(null)}
              >
            <Text style={styles.removeCoordsText}>Remover coordenadas</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.noLocationPlaceholder}>
          <Text style={styles.placeholderIcon}>GPS</Text>
              <Text style={styles.placeholderText}>Nenhuma localização capturada</Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => handleCaptureLocation('diary')}
            disabled={!locationPermission}
          >
        <Text style={styles.actionButtonText}>Capturar Localização</Text>
          </TouchableOpacity>
        </View>

        {/* Seção 4: Salvar */}
        <View style={styles.formSection}>
          <TouchableOpacity
            style={[styles.saveButton, isSaving && styles.saveButtonDisabled]}
            onPress={handleSaveReport}
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
          <Text style={styles.saveButtonText}>Salvar Registro</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Rodapé */}
        <View style={styles.formFooter}>
          <Text style={styles.footerText}>
            Todos os campos com * são obrigatórios
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * ESTILOS
 */
const styles = StyleSheet.create({
  authContainer: { flex: 1, backgroundColor: '#F5F3FF' },
  authContent: { flex: 1, justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 48 },
  authHeader: { alignItems: 'center', marginTop: 20 },
  authTitle: { fontSize: 34, fontWeight: '800', color: '#4C1D95', marginBottom: 8, letterSpacing: -0.5 },
  authSubtitle: { fontSize: 16, color: '#7C3AED', fontWeight: '600' },
  authIconContainer: { width: 110, height: 110, borderRadius: 40, backgroundColor: '#EDE9FE', justifyContent: 'center', alignItems: 'center', marginBottom: 16, shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.15, shadowRadius: 20, elevation: 5 },
  authIcon: { fontSize: 32, fontWeight: '800', color: '#7C3AED' },
  authMessage: { fontSize: 16, color: '#6B7280', textAlign: 'center', marginVertical: 16 },
  authButton: { width: '100%', backgroundColor: '#7C3AED', borderRadius: 20, paddingVertical: 18, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12, shadowColor: '#7C3AED', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  authButtonDisabled: { opacity: 0.6 },
  authButtonText: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  authFooter: { fontSize: 14, color: '#9CA3AF', textAlign: 'center' },
  authFallbackButton: { marginTop: 16, paddingVertical: 16, paddingHorizontal: 24, backgroundColor: '#EDE9FE', borderRadius: 20 },
  authFallbackText: { color: '#7C3AED', fontWeight: '700', textAlign: 'center' },

  // ===== CÂMERA =====
  cameraContainer: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },
  cameraControls: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', backgroundColor: 'rgba(0, 0, 0, 0.6)', paddingVertical: 24, paddingHorizontal: 20, gap: 16, justifyContent: 'center', alignItems: 'center' },
  cameraCancelButton: { paddingHorizontal: 20, paddingVertical: 14, backgroundColor: 'rgba(255, 255, 255, 0.15)', borderRadius: 16 },
  cameraCancelText: { color: '#FFF', fontSize: 15, fontWeight: '600' },
  cameraCaptureButton: { flex: 1, paddingVertical: 16, backgroundColor: '#7C3AED', borderRadius: 16, alignItems: 'center' },
  cameraCaptureButtonDisabled: { opacity: 0.5 },
  cameraCaptureText: { color: '#FFF', fontSize: 16, fontWeight: '700' },

  // ===== FORMULÁRIO =====
  container: { flex: 1, backgroundColor: '#F5F3FF' },
  formContainer: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 50 },
  formHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 },
  formTitle: { fontSize: 26, fontWeight: '800', color: '#4C1D95', marginBottom: 4 },
  formSubtitle: { fontSize: 15, color: '#8B5CF6' },
  formSection: { backgroundColor: '#FFF', borderRadius: 28, padding: 20, marginBottom: 20, shadowColor: '#7C3AED', shadowOpacity: 0.06, shadowRadius: 15, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#7C3AED', marginBottom: 16 },
  formGroup: { marginBottom: 18 },
  label: { fontSize: 14, fontWeight: '600', color: '#4C1D95', marginBottom: 8 },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#EDE9FE', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: '#1E1B4B' },
  textArea: { minHeight: 120, textAlignVertical: 'top', paddingTop: 16 },
  photoPreview: { marginBottom: 16 },
  previewImage: { width: '100%', height: 220, borderRadius: 20, marginBottom: 12 },
  removePhotoButton: { backgroundColor: '#FEE2E2', paddingVertical: 12, borderRadius: 14, alignItems: 'center' },
  removePhotoText: { color: '#EF4444', fontSize: 15, fontWeight: '600' },
  noPhotoPlaceholder: { backgroundColor: '#F8FAFC', borderRadius: 20, paddingVertical: 40, alignItems: 'center', marginBottom: 16, borderWidth: 2, borderColor: '#EDE9FE', borderStyle: 'dashed' },
  noLocationPlaceholder: { backgroundColor: '#F8FAFC', borderRadius: 20, paddingVertical: 40, alignItems: 'center', marginBottom: 16, borderWidth: 2, borderColor: '#EDE9FE', borderStyle: 'dashed' },
  placeholderIcon: { fontSize: 16, fontWeight: '700', color: '#A78BFA', marginBottom: 10 },
  placeholderText: { fontSize: 15, color: '#A78BFA', fontWeight: '500' },
  actionButton: { backgroundColor: '#7C3AED', borderRadius: 16, paddingVertical: 16, paddingHorizontal: 16, alignItems: 'center' },
  actionButtonText: { color: '#FFF', fontSize: 15, fontWeight: '600' },
  locationCard: { backgroundColor: '#F5F3FF', borderRadius: 20, padding: 20, marginBottom: 16 },
  locationLabel: { fontSize: 15, fontWeight: '700', color: '#7C3AED', marginBottom: 8 },
  locationCoords: { fontSize: 14, color: '#4C1D95', marginBottom: 4 },
  locationAccuracy: { fontSize: 13, color: '#8B5CF6', marginTop: 6, fontStyle: 'italic' },
  mapPreview: { width: '100%', height: 160, borderRadius: 16, marginTop: 16, overflow: 'hidden' },
  removeCoordsButton: { marginTop: 16, backgroundColor: '#FEE2E2', paddingVertical: 12, borderRadius: 14, alignItems: 'center' },
  removeCoordsText: { color: '#EF4444', fontSize: 14, fontWeight: '600' },
  saveButton: { backgroundColor: '#6D28D9', borderRadius: 20, paddingVertical: 18, alignItems: 'center', shadowColor: '#6D28D9', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  formFooter: { alignItems: 'center', marginTop: 16 },
  footerText: { fontSize: 13, color: '#A78BFA' },

  // ===== RELATÓRIOS SALVOS =====
  viewReportsBtn: { backgroundColor: '#EDE9FE', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 14, justifyContent: 'center' },
  viewReportsBtnText: { color: '#7C3AED', fontWeight: '700', fontSize: 14 },
  reportsHeader: { flexDirection: 'row', alignItems: 'center', padding: 20, backgroundColor: '#F5F3FF' },
  backButton: { paddingRight: 16 },
  backButtonText: { fontSize: 16, color: '#7C3AED', fontWeight: '700' },
  reportsTitle: { fontSize: 24, fontWeight: '800', color: '#4C1D95' },
  reportsList: { padding: 20 },
  reportCard: { flexDirection: 'row', backgroundColor: '#FFF', borderRadius: 24, padding: 16, marginBottom: 16, shadowColor: '#7C3AED', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  reportImage: { width: 85, height: 85, borderRadius: 16, marginRight: 16, backgroundColor: '#F8FAFC' },
  reportInfo: { flex: 1, justifyContent: 'center' },
  reportName: { fontSize: 17, fontWeight: '700', color: '#4C1D95', marginBottom: 4 },
  reportDate: { fontSize: 13, color: '#8B5CF6', marginBottom: 6 },
  reportNotes: { fontSize: 14, color: '#6B7280' },
  openMapBtn: { marginTop: 10, backgroundColor: '#EDE9FE', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, alignSelf: 'flex-start' },
  openMapBtnText: { color: '#7C3AED', fontSize: 13, fontWeight: '700' },
  noReportsContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  noReportsText: { fontSize: 16, color: '#8B5CF6', textAlign: 'center' },

  // ===== MENU =====
  menuContent: { flex: 1, padding: 24, justifyContent: 'center' },
  menuTitle: { fontSize: 32, fontWeight: '800', color: '#4C1D95', marginBottom: 8 },
  menuSubtitle: { fontSize: 17, color: '#8B5CF6', marginBottom: 40 },
  menuCard: { flexDirection: 'row', backgroundColor: '#FFF', padding: 24, marginBottom: 20, borderRadius: 28, alignItems: 'center', shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.08, shadowRadius: 20, elevation: 4 },
  menuCardTitle: { fontSize: 19, fontWeight: '700', color: '#7C3AED', marginBottom: 6 },
  menuCardDesc: { fontSize: 14, color: '#6B7280', flexShrink: 1, lineHeight: 20 },

  // ===== CARTÃO DE VISITA =====
  bcPreviewCard: { backgroundColor: '#7C3AED', padding: 32, alignItems: 'center', marginBottom: 32, borderRadius: 32, shadowColor: '#7C3AED', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.35, shadowRadius: 20, elevation: 6 },
  bcImageContainer: { width: 110, height: 110, borderRadius: 55, backgroundColor: '#FFF', justifyContent: 'center', alignItems: 'center', marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 8, overflow: 'hidden' },
  bcImage: { width: '100%', height: '100%' },
  bcImagePlaceholder: { width: '100%', height: '100%', backgroundColor: '#EDE9FE', justifyContent: 'center', alignItems: 'center' },
  bcPlaceholderText: { fontSize: 16, fontWeight: '700', color: '#7C3AED' },
  bcNameText: { fontSize: 26, fontWeight: '800', color: '#FFF', marginBottom: 6, textAlign: 'center' },
  bcCourseText: { fontSize: 16, color: '#DDD6FE', marginBottom: 20, textAlign: 'center', fontWeight: '500' },
  bcLocationText: { fontSize: 13, color: '#7C3AED', backgroundColor: '#FFF', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 16, fontWeight: '700', overflow: 'hidden' },
});
