# Clique sur un bouton de l'app par l'accessibilité de Windows, comme le ferait un lecteur d'écran. Utilisé par essai-maj.mjs.
# Usage : powershell -File essai-bouton.ps1 <nom du processus, sans .exe> <texte du bouton> <attente en secondes> [-SansClic]
# Affiche les textes de la fenêtre qui contiennent « 99.0.0 ». Code de sortie : 0 si le bouton a été trouvé, 1 sinon.
param([string]$Processus, [string]$Bouton, [int]$Attente, [switch]$SansClic)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [Windows.Automation.AutomationElement]
$tout = [Windows.Automation.TreeScope]::Descendants
$cherche = New-Object Windows.Automation.AndCondition(
  (New-Object Windows.Automation.PropertyCondition($A::NameProperty, $Bouton)),
  (New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, [Windows.Automation.ControlType]::Button)))
$fin = (Get-Date).AddSeconds($Attente)
$trouve = $null; $fenetre = $null
do {
  $p = Get-Process $Processus -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
  if ($p) {
    $fenetre = $A::FromHandle($p.MainWindowHandle)
    $trouve = $fenetre.FindFirst($tout, $cherche)
  }
  if (-not $trouve) { Start-Sleep -Milliseconds 500 }
} until ($trouve -or (Get-Date) -gt $fin)
if ($fenetre) {
  $textes = $fenetre.FindAll($tout, [Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name }
  $textes | Where-Object { $_ -like "*99.0.0*" } | Select-Object -Unique | ForEach-Object { "  message : $_" }
  if (-not $trouve) { "  bouton absent, éléments lus : $(($textes | Where-Object { $_ } | Select-Object -Unique -First 40) -join ' | ')" }
}
if (-not $trouve) { exit 1 }
if (-not $SansClic) { $trouve.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke() }
exit 0
