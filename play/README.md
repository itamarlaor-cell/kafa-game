# משחקים בקישור — "הזמן ילד"

דף התפריט: https://itamarlaor-cell.github.io/kafa-game/play/

## איך מעדכנים משחק
כשאיתמר כותב "עדכנתי את X, תעדכן בקישור":
1. לקרוא את הגרסה האחרונה של המשחק מהקישור שבטבלה (Artifact read, path index.html).
2. להכניס לפני ה־`<script` הראשון בקובץ את שלוש השורות:
   ```
   <script src="net.js?v=12"></script>
   <script src="sigc.js?v=12"></script>
   <script src="remote.js?v=12"></script>
   ```
   (במאפייה בלבד: `<script src="remote.js?v=12" data-mode="canvas"></script>` — שם משדרים רק את הציור, בלי חלון אישור.)
3. לשמור בשם הקובץ מהטבלה, לבדוק שהמשחק נפתח בלי שגיאות, ולהעלות. הקישור לא משתנה.
4. לא לגעת בשום קובץ מחוץ לתיקייה play.

הערה: משחקים בשיתוף לשונית נפתחים אוטומטית בתוך frame.html (מסגרת בגודל קבוע 1280×720), כדי שאצל הילד המשחק תמיד יוצג גדול ושלם.

## הטבלה
| קובץ | משחק | המקור |
|---|---|---|
| bakery.html | המאפייה הקסומה | https://claude.ai/artifact/8EUC43qWk83RZMcr1Mdzep |
| ourhouse.html | הבית שלנו | https://claude.ai/artifact/YZuxXzDDaXvBKmP4e1YFxj |
| hoops.html | זריקה לסל | https://claude.ai/artifact/V4ve1BW14LM2bFgwS3ewoL |
| balloons.html | מירוץ הבלונים | https://claude.ai/artifact/TLs56fdgBYSCL1jZamWoB3 |
| drawrace.html | מרוץ הציורים | https://claude.ai/artifact/3xnqz66kTwFgFrJya5z71x |
| drawbattle.html | ציירו ולחמו | https://claude.ai/artifact/6Myh9ra7VMUXVME1cF4RoP |
| carrot.html | גבעת הגזר | https://claude.ai/artifact/KLydUTtBtPuM9DHh9RMgbd |
| snakes.html | מקדש הנחשים | https://claude.ai/artifact/TG8M8GhyYSvwGU86tBYe1k |
| volcano.html | הר הגעש | https://claude.ai/artifact/9p8H3pJCHcQBCPo9wo5V4D |
| tictactoe.html | איקס עיגול חי | https://claude.ai/artifact/AsAhjbejSvMXNrZGNeAoo7 |
| conquer.html | כובשים את המפה | https://claude.ai/artifact/S6svp9yvtKXtFeqKffFL4g |
| animalhouse.html | בית לחיה | https://claude.ai/artifact/GJpFpEyAMmC9m3Zj3DhEJ2 |
| tower.html | מגדל נופל | https://claude.ai/artifact/Bo5dBUoBcSBFtkz3o8j7dj |
| striker.html | סופר סטרייקר | https://claude.ai/artifact/9aLmeriUyZS1jBVDv4DF9d |
| slap.html | קרב כאפות | https://claude.ai/artifact/JCnhwofkwdV3ik84AKsVK5 |
| island.html | סוד האי הנעלם | https://claude.ai/artifact/Fm2rYzLsXT4iQekMb2znrw |
| monsterlab.html | מעבדת המפלצות | https://claude.ai/artifact/VDWEQ9owRye5q6HwZUuwHm |
| water.html | בריכת המים | https://claude.ai/artifact/NDyKrwXux5rLpFJukaVGWj |
| potion.html | מעבדת השיקויים | https://claude.ai/artifact/TA79ncVpSbVYP8HXFrRnCv |
| crocodile.html | התנין הרעב | https://claude.ai/artifact/9EADw73kX5p6pVajwo5yEj |

משחק חדש: להוסיף שורה לטבלה וכרטיס בדף התפריט (index.html).
