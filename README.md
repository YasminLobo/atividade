# App de Inspeção de Campo e Cartão de Visitas

Este é um aplicativo móvel construído com **React Native** e **Expo**. O aplicativo oferece funcionalidades de segurança com autenticação biométrica e utilitários voltados para o trabalho em campo, como criação de cartões de visita com geolocalização e um diário de inspeções fotográficas.

## 📱 Funcionalidades

- **Autenticação Biométrica**: Bloqueio de acesso do aplicativo garantindo segurança através de biometria (Face ID, Touch ID ou equivalente no Android).
- **Cartão de Visita**: Criação de um cartão de visitas digital do aluno contendo:
  - Nome e Curso.
  - Foto tirada na hora ou escolhida da galeria.
  - Geolocalização via GPS.
- **Diário de Localização / Inspeção**: Registro de ocorrências ou pontos visitados em campo contendo:
  - Nome do local e notas/observações.
  - Evidência fotográfica capturada na hora ou da galeria.
  - Coordenadas de GPS com visualização em mapa.
- **Armazenamento Local**: Todos os registros e cartões são salvos no dispositivo de forma persistente utilizando o `AsyncStorage`.

## 🛠 Tecnologias e Bibliotecas

- React Native
- Expo
- `expo-camera` e `expo-image-picker` para lidar com fotos.
- `expo-location` para captura de coordenadas GPS.
- `expo-local-authentication` para biometria.
- `expo-file-system` e `expo-media-library` para gerenciar e salvar imagens.
- `@react-native-async-storage/async-storage` para o banco de dados local.
- `react-native-maps` para exibição de mapa.
- `@react-navigation/native` e suas dependências (stack, screens, etc.) configuradas para navegação.

## 🚀 Como rodar o projeto

### Pré-requisitos
* Node.js instalado no seu computador.
* Aplicativo **Expo Go** instalado no seu celular (Android / iOS).

### Instalação

1. Clone o repositório ou baixe os arquivos do projeto.
2. Abra o terminal e acesse a pasta raiz do projeto:
   ```bash
   cd nome-da-pasta
   ```
3. Instale as dependências executando:
   ```bash
   npm install
   ```
4. Inicie o servidor do Expo:
   ```bash
   npx expo start
   ```

### Execução

Após rodar `npx expo start`, um QR Code aparecerá no seu terminal. 

- **Para usuários de Android:** Abra o app Expo Go, escaneie o QR Code e aguarde o app ser carregado.
- **Para usuários de iOS:** Abra a Câmera do seu iPhone, escaneie o QR Code e clique para abrir no Expo Go.

**Aviso Web:** A autenticação biométrica e alguns recursos avançados de salvamento em diretórios físicos não têm suporte ou se comportam de forma diferente ao rodar o projeto no modo Web do Expo. Dê preferência ao uso de um dispositivo físico móvel.

## 📝 Notas

Ao rodar o aplicativo pela primeira vez, será requisitada a permissão para acesso à Câmera, Galeria de Fotos e Localização GPS do dispositivo. Por favor, permita os acessos para o funcionamento correto das ferramentas.
