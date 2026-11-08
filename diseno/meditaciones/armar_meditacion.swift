// ════════════════════════════════════════════════════════════════════════════
// Arma una meditación: une los clips de voz con los silencios del guion.
//
//   swift armar_meditacion.swift <carpeta_de_clips> <salida.m4a> <pausas>
//
// <pausas>: segundos de silencio DESPUÉS de cada clip, separados por coma, en el
// orden de los clips (01.mp3, 02.mp3…). Ej.: "2,4,3,6,6,8,6,4,12,12,6,8,6,4,2".
// Antes del primer clip deja 1,5 s de silencio. Usa solo AVFoundation (macOS).
// ════════════════════════════════════════════════════════════════════════════
import AVFoundation
import Foundation

let args = CommandLine.arguments
guard args.count == 4 else {
  print("Uso: swift armar_meditacion.swift <carpeta_de_clips> <salida.m4a> <pausas>"); exit(1)
}
let carpeta = URL(fileURLWithPath: args[1])
let salida = URL(fileURLWithPath: args[2])
let pausas = args[3].split(separator: ",").map { Double($0.trimmingCharacters(in: .whitespaces))! }

let clips = try FileManager.default.contentsOfDirectory(at: carpeta, includingPropertiesForKeys: nil)
  .filter { $0.pathExtension.lowercased() == "mp3" }
  .sorted { $0.lastPathComponent < $1.lastPathComponent }
guard clips.count == pausas.count else {
  print("✗ Hay \(clips.count) clips y \(pausas.count) pausas: deben coincidir."); exit(1)
}

let escala: CMTimeScale = 44100
let comp = AVMutableComposition()
guard let pista = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else { exit(1) }

var cursor = CMTime(seconds: 1.5, preferredTimescale: escala)
pista.insertEmptyTimeRange(CMTimeRange(start: .zero, duration: cursor))

let grupo = DispatchGroup()
var error: Error?
for (i, url) in clips.enumerated() {
  let asset = AVURLAsset(url: url)
  grupo.enter()
  Task {
    defer { grupo.leave() }
    do {
      let pistas = try await asset.loadTracks(withMediaType: .audio)
      let dur = try await asset.load(.duration)
      guard let p = pistas.first else { throw NSError(domain: "sin audio", code: 1) }
      try pista.insertTimeRange(CMTimeRange(start: .zero, duration: dur), of: p, at: cursor)
      cursor = cursor + dur
      let silencio = CMTime(seconds: pausas[i], preferredTimescale: escala)
      pista.insertEmptyTimeRange(CMTimeRange(start: cursor, duration: silencio))
      cursor = cursor + silencio
      print(String(format: "✓ %@  voz %.1f s + silencio %.0f s", url.lastPathComponent, dur.seconds, pausas[i]))
    } catch let e { error = e }
  }
  grupo.wait()
  if let e = error { print("✗ \(url.lastPathComponent): \(e)"); exit(1) }
}

try? FileManager.default.removeItem(at: salida)
guard let exp = AVAssetExportSession(asset: comp, presetName: AVAssetExportPresetAppleM4A) else { exit(1) }
exp.outputURL = salida
exp.outputFileType = .m4a
let fin = DispatchSemaphore(value: 0)
exp.exportAsynchronously { fin.signal() }
fin.wait()
if exp.status == .completed {
  print(String(format: "✓ Listo: %@ (%.0f s en total)", salida.lastPathComponent, cursor.seconds))
} else {
  print("✗ No se pudo exportar: \(String(describing: exp.error))"); exit(1)
}
