import { create } from 'zustand';
import { Song } from '../types';

interface PlayerState {
  currentSong: Song | null;
  isPlaying: boolean;
  isPlayerScreenOpen: boolean;
  progress: number;
  duration: number;
  setCurrentSong: (song: Song | null) => void;
  setIsPlaying: (isPlaying: boolean) => void;
  setIsPlayerScreenOpen: (open: boolean) => void;
  setProgress: (progress: number) => void;
  setDuration: (duration: number) => void;
}

export const usePlayerStore = create<PlayerState>((set) => ({
  currentSong: null,
  isPlaying: false,
  isPlayerScreenOpen: false,
  progress: 0,
  duration: 0,
  setCurrentSong: (song) => set({ currentSong: song }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setIsPlayerScreenOpen: (open) => set({ isPlayerScreenOpen: open }),
  setProgress: (progress) => set({ progress }),
  setDuration: (duration) => set({ duration }),
}));