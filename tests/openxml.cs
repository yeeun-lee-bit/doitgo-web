// 저장한 XLSX·DOCX가 Microsoft의 공식 규격 검사(Open XML SDK)를 통과하는지 봅니다. 원본에 이미 있던 오류는 뺍니다.
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Validation;

HashSet<string> Known(string folder) {
  var found = new HashSet<string>();
  foreach (var file in Directory.GetFiles(folder)) if (file.EndsWith(".xlsx") || file.EndsWith(".docx")) foreach (var item in Check(file)) found.Add(item);
  return found;
}
IEnumerable<string> Check(string file) {
  using OpenXmlPackage doc = file.EndsWith(".xlsx") ? SpreadsheetDocument.Open(file, false) : WordprocessingDocument.Open(file, false);
  return new OpenXmlValidator(FileFormatVersions.Microsoft365).Validate(doc).Select(e => $"{e.Id} {e.Part?.Uri} {e.Description}").ToList();
}
var known = Known(args[1]);
int total = 0, good = 0;
foreach (var file in Directory.GetFiles(args[0], "*", SearchOption.AllDirectories).Where(f => f.EndsWith(".xlsx") || f.EndsWith(".docx"))) {
  total++;
  try {
    var errors = Check(file).Where(e => !known.Contains(e)).ToList();
    if (errors.Count == 0) { good++; Console.WriteLine($"통과 {Path.GetFileName(file)}"); }
    else Console.WriteLine($"실패 {Path.GetFileName(file)} {errors.Count}건: {string.Join(" | ", errors.Take(3))}");
  } catch (Exception e) { Console.WriteLine($"실패 {Path.GetFileName(file)} 열리지 않음: {e.Message}"); }
}
Console.WriteLine($"Open XML SDK 검사 {good}/{total} 통과");
