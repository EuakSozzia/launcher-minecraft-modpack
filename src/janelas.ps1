# Vigia o TLauncher aberto por nos. Comeca ANTES dele; recebe pela entrada: "pid N", "mostrar", "matar".
# Avisa pela saida: pronto, jogo, lento, aviso, caiu, erro, fim.
$ErrorActionPreference = 'Stop'
Add-Type @'
using System; using System.Text; using System.Threading; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Jan {
  delegate bool P(IntPtr h, IntPtr l);
  delegate void Ev(IntPtr k, uint e, IntPtr h, int o, int c, uint t, uint q);
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct PE { public uint tam, uso, pid; public IntPtr heap; public uint mod, th, pai; public int pri; public uint fl; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string exe; }
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr h; public uint m; public IntPtr w, l; public uint t; public int x, y; }
  [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(uint f, uint p);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr s, ref PE e);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr s, ref PE e);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint a, uint b, IntPtr m, Ev f, uint p, uint t, uint fl);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern bool EnumWindows(P p, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h, int i, int v);
  [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint c, byte a, uint f);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  static readonly object T = new object();
  static readonly HashSet<uint> arvore = new HashSet<uint>();
  static readonly HashSet<IntPtr> guardadas = new HashSet<IntPtr>();
  static Ev fixo;
  public static volatile bool Mostrar, Matar; public static volatile uint Raiz, Jogo; public static int Dialogos;
  static string Classe(IntPtr h) { var c = new StringBuilder(100); GetClassName(h, c, 100); return c.ToString(); }
  public static uint[] Atualizar() { // processos filhos, netos...
    var l = new List<PE>(); var s = CreateToolhelp32Snapshot(2, 0); var e = new PE(); e.tam = (uint)Marshal.SizeOf(typeof(PE));
    if (Process32FirstW(s, ref e)) do l.Add(e); while (Process32NextW(s, ref e)); CloseHandle(s);
    lock (T) {
      if (Raiz == 0) return new uint[0];
      arvore.Add(Raiz); bool mudou = true;
      while (mudou) { mudou = false; foreach (var p in l) if (arvore.Contains(p.pai) && arvore.Add(p.pid)) mudou = true; }
      var vivos = new List<uint>(); foreach (var p in l) if (arvore.Contains(p.pid)) vivos.Add(p.pid); return vivos.ToArray();
    }
  }
  static bool Nossa(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); lock (T) return arvore.Contains(p); }
  static void Tratar(IntPtr h, bool nova) {
    if (Mostrar || !Nossa(h)) return;
    var c = Classe(h); if (c == "GLFW30" || c == "IME" || c.StartsWith("GLFW")) return;
    if (!nova && !IsWindowVisible(h)) return;
    lock (T) guardadas.Add(h);
    SetWindowLong(h, -20, GetWindowLong(h, -20) | 0x80000); SetLayeredWindowAttributes(h, 0, 0, 2); // transparente ja ao nascer
    if (IsWindowVisible(h)) ShowWindow(h, 0);
  }
  public static void Varrer() {
    int d = 0; uint jogo = 0;
    EnumWindows((h, l) => {
      if (!Nossa(h)) return true; var c = Classe(h);
      if (c == "GLFW30") { if (IsWindowVisible(h)) { uint p; GetWindowThreadProcessId(h, out p); jogo = p; } return true; }
      if (c == "SunAwtDialog" || c == "#32770") { bool g; lock (T) g = guardadas.Contains(h); if (g || IsWindowVisible(h)) d++; }
      Tratar(h, false); return true; }, IntPtr.Zero);
    Dialogos = d; if (jogo != 0) Jogo = jogo;
  }
  public static void Revelar() {
    Mostrar = true; IntPtr u = IntPtr.Zero; List<IntPtr> l; lock (T) l = new List<IntPtr>(guardadas);
    foreach (var h in l) { var c = Classe(h); SetLayeredWindowAttributes(h, 0, 255, 2); if (c == "SunAwtFrame" || c == "SunAwtDialog" || c == "#32770") { ShowWindow(h, 5); u = h; } }
    if (u != IntPtr.Zero) SetForegroundWindow(u);
  }
  public static void Comecar() {
    var g = new Thread(() => {
      fixo = (k, e, h, o, c, t, q) => { if (o == 0 && h != IntPtr.Zero && Raiz != 0 && (e == 0x8000 || e == 0x8002) && GetAncestor(h, 2) == h) Tratar(h, e == 0x8000); };
      SetWinEventHook(0x8000, 0x8002, IntPtr.Zero, fixo, 0, 0, 0); MSG m; while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { }
    }); g.IsBackground = true; g.Priority = ThreadPriority.Highest; g.Start();
    var r = new Thread(() => { string s; while ((s = Console.In.ReadLine()) != null) { s = s.Trim(); if (s.StartsWith("pid ")) { Raiz = uint.Parse(s.Substring(4)); } else if (s == "mostrar") Mostrar = true; else if (s == "matar") Matar = true; } if (Jogo == 0) Matar = true; });
    r.IsBackground = true; r.Start();
  }
}
'@
function Dizer($t) { try { [Console]::Out.WriteLine($t); [Console]::Out.Flush() } catch {} }
function MatarTudo { foreach ($p in [Jan]::Atualizar()) { if ($p -ne [Jan]::Jogo) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue } } }
[Jan]::Comecar(); Dizer 'pronto'
while ([Jan]::Raiz -eq 0) { if ([Jan]::Matar) { exit }; Start-Sleep -Milliseconds 20 }
$ini = Get-Date; $ditos = @{}; $revelado = $false; $dlg = $null; $viuFilho = $false; $semFilho = $null; $raiz = [Jan]::Raiz
function UmaVez($t) { if (-not $ditos[$t]) { $ditos[$t] = 1; Dizer $t } }
while ($true) {
  $vivos = [Jan]::Atualizar(); [Jan]::Varrer()
  if (-not $vivos.Count) { break }
  if ([Jan]::Matar) { MatarTudo; break }
  if ([Jan]::Mostrar -and -not $revelado) { $revelado = $true; [Jan]::Revelar() }
  if ([Jan]::Jogo) {
    if ($revelado) { $revelado = $false; [Jan]::Mostrar = $false }
    UmaVez 'jogo'
    if ($vivos -notcontains [Jan]::Jogo) {
      Start-Sleep 3; [void][Jan]::Atualizar(); [Jan]::Varrer()
      if ([Jan]::Dialogos) { Dizer 'erro' }   # o jogo caiu
      MatarTudo; break
    }
    Start-Sleep -Milliseconds 400; continue
  }
  if ([Jan]::Dialogos) { if (-not $dlg) { $dlg = Get-Date } elseif (((Get-Date) - $dlg).TotalSeconds -gt 2) { UmaVez 'aviso' } } else { $dlg = $null }
  if (((Get-Date) - $ini).TotalSeconds -gt 45) { UmaVez 'lento' }
  Start-Sleep -Milliseconds 60
}
Dizer 'fim'
