// Jogo de teste do BahLife Launcher: só uma janelinha dizendo qual versão foi aberta.
// O script criar-jogo-de-teste.ps1 compila este arquivo como BahLife.exe.
using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

static class JogoDeTeste
{
    const string VERSAO = "__VERSAO__";

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        var janela = new Form
        {
            Text = "BahLife (jogo de teste) " + VERSAO,
            Width = 520,
            Height = 300,
            StartPosition = FormStartPosition.CenterScreen,
            BackColor = Color.FromArgb(138, 92, 246),
            FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false
        };
        string pasta = AppDomain.CurrentDomain.BaseDirectory;
        string extra = File.Exists(Path.Combine(pasta, "dados", "leia.txt"))
            ? "A pasta \"dados\" também foi instalada."
            : "Atenção: a pasta \"dados\" não foi encontrada.";
        var texto = new Label
        {
            Text = "O launcher funcionou!\n\nJogo de teste, versão " + VERSAO + "\n\n" + extra,
            Dock = DockStyle.Fill,
            TextAlign = ContentAlignment.MiddleCenter,
            ForeColor = Color.White,
            Font = new Font("Segoe UI", 14, FontStyle.Bold)
        };
        janela.Controls.Add(texto);
        Application.Run(janela);
    }
}
