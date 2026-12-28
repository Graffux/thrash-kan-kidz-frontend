import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  Pressable,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
  PanResponder,
  Animated,
  Easing,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { Stack } from "expo-router";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useApp } from "../src/context/AppContext";
import AsyncStorage from "@react-native-async-storage/async-storage";

const puzzleArt = require("../assets/puzzles/igore/igore-puzzle.jpg");
const PUZZLE_IMAGES = [
  require("../assets/puzzles/igore/pieces/igore_piece_01.jpg"),
  require("../assets/puzzles/igore/pieces/igore_piece_02.jpg"),
  require("../assets/puzzles/igore/pieces/igore_piece_03.jpg"),
  require("../assets/puzzles/igore/pieces/igore_piece_04.jpg"),
  require("../assets/puzzles/igore/pieces/igore_piece_05.jpg"),
  require("../assets/puzzles/igore/pieces/igore_piece_06.jpg"),
  require("../assets/puzzles/igore/pieces/igore_piece_07.jpg"),
  require("../assets/puzzles/igore/pieces/igore_piece_08.jpg"),
  require("../assets/puzzles/igore/pieces/igore_piece_09.jpg"),
];
const foilBack = require("../assets/puzzles/igore/igore-back.jpg");
const PREVIEW_STORAGE_KEY = "tkk_igore_puzzle_preview_v1";
const COLLECTION_STORAGE_KEY = "tkk_igore_puzzle_collection_v1";
const INITIAL_PIECES = [3, 0, 7, 1, 8, 4, 6, 2, 5];

// IGORE_COLLECTION_MODE_V1
// Assign these IDs only when the official daily reward cards are ready.
const PUZZLE_PIECE_CARD_IDS: string[] = [
  "card_daily_puzzle_ronnie_the_slayer",
  "card_daily_puzzle_chocolate_chip",
  "card_daily_puzzle_marty_fried_man",
  "card_daily_puzzle_alex_skull_nick",
  "card_daily_puzzle_frank_backfire",
  "card_daily_puzzle_t_rex_brown",
  "card_daily_puzzle_dan_spits",
  "card_daily_puzzle_dave_bombardo",
  "card_daily_puzzle_rocky_gorge",
];

export default function IgorePuzzleScreen() {
  const { user } = useApp();
  return <IgorePuzzleBoard key={user?.id ?? "guest"} />;
}

function IgorePuzzleBoard() {
  const { width } = useWindowDimensions();
  const { user, userCards, apiUrl, refreshData } = useApp();
  const previewMode: boolean = false;
  const collectionStorageKey = user?.id
    ? `${COLLECTION_STORAGE_KEY}:${user.id}`
    : null;
  const [expanded, setExpanded] = useState(false);

  const ownedPieces = new Set(
    PUZZLE_PIECE_CARD_IDS.flatMap((cardId, index) =>
      userCards.some(
        (entry) => entry.card?.id === cardId && entry.quantity > 0
      ) ? [index] : []
    )
  );
  const availableCount = ownedPieces.size;
  const [claimPassword, setClaimPassword] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState("");
  const [claimConfirmed, setClaimConfirmed] = useState(false);
  const claimInFlight = useRef(false);

  const rewardOwned = claimConfirmed || userCards.some(
    (entry) =>
      entry.card?.id === "card_puzzle_igore_cavahorror_foil" &&
      entry.quantity > 0
  );
  // IGORE_FOIL_PREVIEW_V1
  const [foilFlipped, setFoilFlipped] = useState(false);
  const foilRotation = useRef(new Animated.Value(0)).current;
  const foilShimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(foilShimmer, {
        toValue: 1,
        duration: 2800,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [foilShimmer]);

  const flipFoil = () => {
    const next = !foilFlipped;
    setFoilFlipped(next);
    Animated.timing(foilRotation, {
      toValue: next ? 1 : 0,
      duration: 700,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: true,
    }).start();
  };

  const foilFrontRotation = foilRotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });
  const foilBackRotation = foilRotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["180deg", "360deg"],
  });
  const shimmerX = foilShimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-320, 320],
  });
  const frameWidth = Math.min(width - 16, 420);
  const frameHeight = frameWidth * 1536 / 1024;
  const boardSize = expanded
    ? Math.floor(Math.min(width - 40, 354) / 3) * 3
    : frameWidth * 0.57;
  const boardHeight = expanded
    ? boardSize * 1536 / 1017
    : frameHeight * 0.52;
  const tileHeight = (boardHeight - 4) / 3;
  const tileSize = (boardSize - 4) / 3;

  const [previewPieces, setPreviewPieces] = useState<number[]>(INITIAL_PIECES);
  const [collectionPieces, setCollectionPieces] = useState<number[]>(INITIAL_PIECES);
  const [selected, setSelected] = useState<number | null>(null);
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [collectionLoaded, setCollectionLoaded] = useState(false);
  const pieces = previewMode ? previewPieces : collectionPieces;
  const setPieces = previewMode ? setPreviewPieces : setCollectionPieces;

  const piecesRef = useRef(pieces);
  const previewModeRef = useRef(previewMode);
  const ownedPiecesRef = useRef(ownedPieces);
  const setPiecesRef = useRef(setPieces);
  const [dragging, setDragging] = useState<number | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const draggingRef = useRef<number | null>(null);
  const dragOffsetRef = useRef({ x: 0, y: 0 });

  piecesRef.current = pieces;
  previewModeRef.current = previewMode;
  ownedPiecesRef.current = ownedPieces;
  setPiecesRef.current = setPieces;

  const beginDrag = (position: number) => {
    if (!previewMode && !collectionLoaded) return;
    if (!previewModeRef.current &&
        !ownedPiecesRef.current.has(piecesRef.current[position])) return;
    draggingRef.current = position;
    dragOffsetRef.current = { x: 0, y: 0 };
    setDragOffset({ x: 0, y: 0 });
    setDragging(position);
    setSelected(null);
  };

  const moveDrag = (position: number, x: number, y: number) => {
    if (draggingRef.current !== position) return;
    dragOffsetRef.current = { x, y };
    setDragOffset({ x, y });
  };

  const finishDrag = (position: number, x: number, y: number) => {
    if (draggingRef.current !== position) return;

    draggingRef.current = null;
    setDragging(null);
    setDragOffset({ x: 0, y: 0 });

    const startRow = Math.floor(position / 3);
    const startCol = position % 3;
    const endCol = startCol + Math.round(x / tileSize);
    const endRow = startRow + Math.round(y / tileHeight);

    if (endCol < 0 || endCol > 2 || endRow < 0 || endRow > 2) return;

    const target = endRow * 3 + endCol;
    if (target === position) return;

    if (!previewModeRef.current &&
        !ownedPiecesRef.current.has(piecesRef.current[position])) return;

    const next = [...piecesRef.current];
    [next[position], next[target]] = [next[target], next[position]];
    setPiecesRef.current(next);
    setSelected(null);
  };

  useEffect(() => {
    let active = true;

    const validPieces = (value: unknown): value is number[] =>
      Array.isArray(value) &&
      value.length === 9 &&
      value.every(
        (piece) => Number.isInteger(piece) && piece >= 0 && piece < 9
      ) &&
      new Set(value).size === 9;

    const load = async (
      key: string,
      setter: (value: number[]) => void,
      markLoaded: (value: boolean) => void
    ) => {
      try {
        const saved = await AsyncStorage.getItem(key);
        if (active && saved) {
          const parsed: unknown = JSON.parse(saved);
          if (validPieces(parsed)) setter(parsed);
        }
      } catch {
        // Keep the default arrangement if loading fails.
      } finally {
        if (active) markLoaded(true);
      }
    };

    load(PREVIEW_STORAGE_KEY, setPreviewPieces, setPreviewLoaded);
    if (collectionStorageKey) {
      load(collectionStorageKey, setCollectionPieces, setCollectionLoaded);
    }

    return () => { active = false; };
  }, [collectionStorageKey]);

  useEffect(() => {
    if (!previewLoaded) return;
    AsyncStorage.setItem(
      PREVIEW_STORAGE_KEY,
      JSON.stringify(previewPieces)
    ).catch(() => {});
  }, [previewPieces, previewLoaded]);

  useEffect(() => {
    if (!collectionLoaded || !collectionStorageKey) return;
    AsyncStorage.setItem(
      collectionStorageKey,
      JSON.stringify(collectionPieces)
    ).catch(() => {});
  }, [collectionPieces, collectionLoaded, collectionStorageKey]);

  const swapPositions = (from: number, to: number) => {
    if (!previewMode && !collectionLoaded) return;
    if (from === to || from < 0 || to < 0 || from > 8 || to > 8) {
      return;
    }
    if (!previewMode && !ownedPieces.has(piecesRef.current[from])) {
      return;
    }

    setPieces((previous) => {
      const next = [...previous];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
    setSelected(null);
  };

  const createPieceGesture = (position: number) =>
    Gesture.Pan()
      .minDistance(8)
      .runOnJS(true)
      .onStart(() => beginDrag(position))
      .onUpdate((event) =>
        moveDrag(position, event.translationX, event.translationY)
      )
      .onEnd((event) =>
        finishDrag(position, event.translationX, event.translationY)
      )
      .onFinalize(() => {
        if (draggingRef.current === position) {
          draggingRef.current = null;
          setDragging(null);
          setDragOffset({ x: 0, y: 0 });
        }
      });

  const correctlyPlaced = pieces.filter(
    (piece, position) => piece === position
  ).length;

  const canClaim =
    !!user?.id &&
    collectionLoaded &&
    availableCount === 9 &&
    correctlyPlaced === 9 &&
    !rewardOwned &&
    !previewMode;

  const claimReward = async () => {
    if (!canClaim || !user?.id || claimInFlight.current) return;

    if (!claimPassword) {
      setClaimError("Enter your account password.");
      return;
    }

    claimInFlight.current = true;
    setClaiming(true);
    setClaimError("");

    try {
      const base = apiUrl.replace(/\/+$/, "");
      const endpoint = base.endsWith("/api") ? base : `${base}/api`;

      if (!endpoint.startsWith("https://")) {
        throw new Error("A secure connection is required.");
      }

      const response = await fetch(
        `${endpoint}/users/${encodeURIComponent(user.id)}/puzzles/igore/claim`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            password: claimPassword,
            pieces: [...pieces],
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || result.success !== true) {
        throw new Error(
          typeof result.detail === "string"
            ? result.detail
            : "Unable to claim reward. Please try again."
        );
      }

      setClaimConfirmed(true);
      setClaimPassword("");

      try {
        await refreshData();
      } catch {
        setClaimError(
          "Reward awarded. Reopen your collection to refresh it."
        );
      }
    } catch (error) {
      setClaimError(
        error instanceof Error
          ? error.message
          : "Unable to claim reward. Please try again."
      );
    } finally {
      setClaimPassword("");
      setClaiming(false);
      claimInFlight.current = false;
    }
  };

  const tapPiece = (position: number) => {
    if (!previewMode && !ownedPieces.has(pieces[position])) {
      if (selected !== null) {
        swapPositions(selected, position);
      }
      return;
    }
    if (selected === null) {
      setSelected(position);
    } else {
      swapPositions(selected, position);
      setSelected(null);
    }
  };

  return (
    <ScrollView
      scrollEnabled={dragging === null}
      style={styles.page}
      contentContainerStyle={styles.content}
    >
      <Stack.Screen options={{ title: "I-Gore Puzzle" }} />

      <Text style={styles.title}>I-GORE CAVAHORROR</Text>
      <Text style={styles.subtitle}>THE NINE-PIECE PUZZLE</Text>



      <Text style={styles.progress}>
        {previewMode
          ? `${correctlyPlaced} / 9 pieces correctly placed (preview)`
          : `${availableCount} / 9 puzzle pieces collected`}
      </Text>

      <Pressable
        onPress={() => {
          setExpanded((previous) => !previous);
          setSelected(null);
        }}
        style={styles.expandButton}
      >
        <Text style={styles.expandButtonText}>
          {expanded ? "SHOW FRAME" : "EXPAND PUZZLE"}
        </Text>
      </Pressable>

      <View
        style={{
          width: expanded ? boardSize : frameWidth,
          height: expanded ? boardHeight : frameHeight,
          position: "relative",
        }}
      >
        {!expanded && <Image
          source={require("../assets/puzzles/igore/thrash-puzzle-frame.png")}
          resizeMode="stretch"
          style={{
            width: frameWidth,
            height: frameHeight,
            position: "absolute",
          }}
        />}
        <View

          style={[
            styles.board,
            {
              position: "absolute",
              left: expanded ? 0 : frameWidth * 0.215,
              top: expanded ? 0 : frameHeight * 0.235,
              width: boardSize,
              height: boardHeight,
            },
          ]}
        >
        {pieces.map((piece, position) => {
          const row = Math.floor(piece / 3);
          const column = piece % 3;

          return (
            <GestureDetector key={position} gesture={createPieceGesture(position)}>
              <Pressable
                onPress={() => tapPiece(position)}
                style={[
                  styles.tile,
                  { width: tileSize, height: tileHeight },
                  selected === position && styles.selected,
                  dragging === position && {
                    zIndex: 100,
                    elevation: 20,
                    overflow: "visible",
                    transform: [
                      { translateX: dragOffset.x },
                      { translateY: dragOffset.y },
                    ],
                  },
                ]}
              >
                <View style={styles.crop}>
                  {(previewMode || ownedPieces.has(piece)) ? (
                    <Image
  source={PUZZLE_IMAGES[piece]}
  resizeMode="stretch"
  style={{
    width: "100%",
    height: "100%",
  }}
/>
                  ) : (
                    <View style={styles.lockedPiece}>
                      <Text style={styles.lockedSymbol}>?</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            </GestureDetector>
          );
        })}
        </View>
      </View>

      <Text style={styles.instructions}>
        Drag pieces to swap positions, or tap two pieces.
      </Text>

      {canClaim && (
        <View style={styles.foilSection}>
          <Text style={styles.complete}>
            PUZZLE COMPLETE!
          </Text>
          <Text style={styles.foilTitle}>
            CLAIM YOUR EXCLUSIVE FOIL
          </Text>
          <Text style={styles.instructions}>
            Confirm your account password to claim your reward.
          </Text>
          <TextInput
            style={styles.claimInput}
            placeholder="Account password"
            placeholderTextColor="#888888"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            value={claimPassword}
            editable={!claiming}
            onChangeText={setClaimPassword}
          />
          <Pressable
            style={[
              styles.claimButton,
              claiming && { opacity: 0.5 },
            ]}
            disabled={claiming}
            onPress={claimReward}
            accessibilityRole="button"
          >
            {claiming ? (
              <ActivityIndicator color="#000000" />
            ) : (
              <Text style={styles.claimButtonText}>
                CLAIM I-GORE FOIL REWARD
              </Text>
            )}
          </Pressable>
        </View>
      )}

      {!!claimError && (
        <Text style={styles.claimError}>{claimError}</Text>
      )}

      {rewardOwned && (
        <Text style={styles.complete}>
          EXCLUSIVE FOIL REWARD COLLECTED!
        </Text>
      )}


      {(rewardOwned || (previewMode && correctlyPlaced === 9)) && (
        <View style={styles.foilSection}>
          <Text style={styles.foilTitle}>I-GORE FOIL EDITION</Text>
          <Pressable
            onPress={flipFoil}
            accessibilityRole="button"
            accessibilityLabel="Flip I-Gore foil reward"
            style={styles.foilCard}
          >
            <Animated.View
              style={[
                styles.foilFace,
                { transform: [{ perspective: 1000 }, { rotateY: foilFrontRotation }] },
              ]}
            >
              <Image source={puzzleArt} style={styles.foilImage} resizeMode="stretch" />
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.foilShimmer,
                  { transform: [{ translateX: shimmerX }, { rotate: "22deg" }] },
                ]}
              />
            </Animated.View>
            <Animated.View
              style={[
                styles.foilFace,
                { transform: [{ perspective: 1000 }, { rotateY: foilBackRotation }] },
              ]}
            >
              <Image source={foilBack} style={styles.foilImage} resizeMode="stretch" />
            </Animated.View>
          </Pressable>
          <Text style={styles.foilHint}>TAP CARD TO FLIP</Text>
        </View>
      )}

      <Text style={styles.notice}>
        Collect all nine puzzle cards through Daily Challenges
        or trading to unlock the exclusive I-Gore foil reward.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  claimInput: {
    width: "90%",
    backgroundColor: "#181818",
    color: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#FFD700",
    borderRadius: 8,
    padding: 14,
    marginVertical: 12,
    fontSize: 16,
  },
  claimButton: {
    backgroundColor: "#FFD700",
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginVertical: 10,
  },
  claimButtonText: {
    color: "#000000",
    fontWeight: "900",
    fontSize: 14,
    textAlign: "center",
  },
  claimError: {
    color: "#FF6666",
    textAlign: "center",
    margin: 12,
    fontSize: 14,
  },
  modeRow: {
    flexDirection: "row",
    marginTop: 18,
    gap: 8,
  },
  modeButton: {
    backgroundColor: "#222222",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#555555",
  },
  modeActive: {
    backgroundColor: "#665000",
    borderColor: "#FFD700",
  },
  modeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
  },
  lockedPiece: {
    flex: 1,
    backgroundColor: "#161616",
    alignItems: "center",
    justifyContent: "center",
  },
  lockedSymbol: {
    color: "#777777",
    fontSize: 26,
    fontWeight: "900",
  },

  foilSection: {
    alignItems: "center",
    marginTop: 20,
    width: "100%",
  },
  foilTitle: {
    color: "#FFD700",
    fontSize: 20,
    fontWeight: "900",
    textShadowColor: "#FFD700",
    textShadowRadius: 12,
    marginBottom: 14,
  },
  foilCard: {
    width: 240,
    height: 360,
    borderWidth: 4,
    borderColor: "#FFD700",
    borderRadius: 12,
    backgroundColor: "#111111",
    overflow: "hidden",
    elevation: 12,
  },
  foilFace: {
    position: "absolute",
    width: "100%",
    height: "100%",
    backfaceVisibility: "hidden",
    overflow: "hidden",
  },
  foilImage: {
    width: "100%",
    height: "100%",
  },
  foilShimmer: {
    position: "absolute",
    top: -70,
    bottom: -70,
    width: 75,
    backgroundColor: "rgba(255,255,210,0.27)",
  },
  foilHint: {
    color: "#CCCCCC",
    fontSize: 12,
    marginTop: 14,
    letterSpacing: 1,
  },

  page: { flex: 1, backgroundColor: "#080808" },
  content: {
    alignItems: "center",
    padding: 16,
    paddingBottom: 40,
  },
  title: {
    color: "#FFD700",
    fontSize: 25,
    fontWeight: "900",
    textAlign: "center",
    marginTop: 16,
  },
  subtitle: {
    color: "#CCCCCC",
    fontSize: 13,
    letterSpacing: 2,
    marginTop: 5,
  },
  progress: {
    color: "#FFFFFF",
    fontSize: 16,
    marginVertical: 22,
  },
  expandButton: {
    backgroundColor: "#FFD700",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginBottom: 18,
  },
  expandButtonText: {
    color: "#080808",
    fontWeight: "900",
    fontSize: 15,
    letterSpacing: 1,
    textAlign: "center",
  },
  board: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderWidth: 2,
    borderColor: "#FFD700",
    overflow: "hidden",
  },
  tile: {
    borderWidth: 1,
    borderColor: "#333333",
    overflow: "hidden",
    flexShrink: 0,
  },
  crop: { flex: 1, overflow: "hidden" },
  selected: {
    borderColor: "#FFD700",
    borderWidth: 3,
  },
  number: {
    position: "absolute",
    bottom: 3,
    right: 5,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
    textShadowColor: "#000000",
    textShadowRadius: 4,
  },
  instructions: {
    color: "#CCCCCC",
    marginTop: 22,
    textAlign: "center",
  },
  complete: {
    color: "#FFD700",
    fontSize: 18,
    fontWeight: "900",
    textAlign: "center",
    marginTop: 20,
  },
  notice: {
    color: "#777777",
    fontSize: 12,
    textAlign: "center",
    marginTop: 30,
  },
});
