using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;

class IconGen
{
    static GraphicsPath RoundedRect(RectangleF r, float radius)
    {
        float d = Math.Min(radius * 2f, Math.Min(r.Width, r.Height));
        var p = new GraphicsPath();
        p.AddArc(r.X, r.Y, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }

    static Bitmap RenderIcon(int size)
    {
        var bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.Half;
            g.Clear(Color.Transparent);

            float s = size / 256f;
            // Minimal padding (4px at 256px) so the taskbar icon fills the full tile crisply
            var outer = new RectangleF(4 * s, 4 * s, 248 * s, 248 * s);
            using (var path = RoundedRect(outer, 54 * s))
            using (var bg = new LinearGradientBrush(outer, Color.FromArgb(36, 26, 98), Color.FromArgb(124, 58, 237), LinearGradientMode.ForwardDiagonal))
            {
                g.FillPath(bg, path);
                if (size >= 32)
                {
                    using (var borderPen = new Pen(Color.FromArgb(145, 196, 181, 253), Math.Max(1.2f, 5 * s)))
                    {
                        g.DrawPath(borderPen, path);
                    }
                }
            }

            // Crisp, bold open-book pages scaled large for 24px/32px taskbar legibility
            using (var leftPage = RoundedRect(new RectangleF(42 * s, 50 * s, 80 * s, 152 * s), 14 * s))
            using (var rightPage = RoundedRect(new RectangleF(134 * s, 50 * s, 80 * s, 152 * s), 14 * s))
            using (var pageBrushL = new SolidBrush(Color.FromArgb(250, 248, 255)))
            using (var pageBrushR = new SolidBrush(Color.FromArgb(236, 229, 255)))
            {
                g.FillPath(pageBrushL, leftPage);
                g.FillPath(pageBrushR, rightPage);
            }

            // High-contrast manga panels
            using (var p1 = RoundedRect(new RectangleF(56 * s, 70 * s, 52 * s, 44 * s), 7 * s))
            using (var p2 = RoundedRect(new RectangleF(56 * s, 126 * s, 52 * s, 58 * s), 7 * s))
            using (var p3 = RoundedRect(new RectangleF(148 * s, 126 * s, 52 * s, 58 * s), 7 * s))
            using (var b1 = new SolidBrush(Color.FromArgb(235, 76, 29, 149)))
            using (var b2 = new SolidBrush(Color.FromArgb(220, 109, 40, 217)))
            {
                g.FillPath(b1, p1);
                g.FillPath(b2, p2);
                g.FillPath(b2, p3);
            }

            // Bold pink-violet bookmark ribbon
            PointF[] ribbon = new PointF[]
            {
                new PointF(152 * s, 32 * s),
                new PointF(196 * s, 32 * s),
                new PointF(196 * s, 114 * s),
                new PointF(174 * s, 96 * s),
                new PointF(152 * s, 114 * s),
            };
            using (var rb = new LinearGradientBrush(new RectangleF(152 * s, 32 * s, 44 * s, 82 * s), Color.FromArgb(216, 148, 255), Color.FromArgb(236, 72, 153), LinearGradientMode.Vertical))
            {
                g.FillPolygon(rb, ribbon);
            }
        }
        return bmp;
    }

    static byte[] PngBytes(Bitmap bmp)
    {
        using (var ms = new MemoryStream())
        {
            bmp.Save(ms, ImageFormat.Png);
            return ms.ToArray();
        }
    }

    static void Main(string[] args)
    {
        string publicDir = args[0];
        string outIco = args[1];
        Directory.CreateDirectory(publicDir);
        Directory.CreateDirectory(Path.GetDirectoryName(outIco));

        // Save crisp individual PNGs for browser/taskbar exact DPI selection
        int[] pngSizes = new int[] { 32, 48, 128, 256 };
        foreach (int sz in pngSizes)
        {
            using (var b = RenderIcon(sz))
            {
                string name = sz == 256 ? "icon.png" : ("icon-" + sz + ".png");
                b.Save(Path.Combine(publicDir, name), ImageFormat.Png);
            }
        }

        // Save multi-resolution ICO including 24px & 40px (exact Windows taskbar sizes at 100%/125%/150% DPI)
        int[] icoSizes = new int[] { 16, 24, 32, 40, 48, 64, 128, 256 };
        var blobs = new List<byte[]>();
        foreach (int sz in icoSizes)
        {
            using (var b = RenderIcon(sz)) blobs.Add(PngBytes(b));
        }
        using (var fs = new FileStream(outIco, FileMode.Create, FileAccess.Write))
        using (var bw = new BinaryWriter(fs))
        {
            bw.Write((ushort)0);
            bw.Write((ushort)1);
            bw.Write((ushort)icoSizes.Length);
            int offset = 6 + (16 * icoSizes.Length);
            for (int i = 0; i < icoSizes.Length; i++)
            {
                int sz = icoSizes[i];
                bw.Write((byte)(sz >= 256 ? 0 : sz));
                bw.Write((byte)(sz >= 256 ? 0 : sz));
                bw.Write((byte)0);
                bw.Write((byte)0);
                bw.Write((ushort)1);
                bw.Write((ushort)32);
                bw.Write(blobs[i].Length);
                bw.Write(offset);
                offset += blobs[i].Length;
            }
            foreach (var blob in blobs) bw.Write(blob);
        }
    }
}
